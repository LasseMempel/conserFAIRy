"""The header of a vocabulary or ontology project (ADR-0011, ADR-0016): the `skos:ConceptScheme` or `owl:Ontology` description,
stored on the Project (title, description, license as columns, the rest in `metadata`) and validated by its Pydantic model only."""

from dataclasses import dataclass

from django.db import transaction
from django.db.models import F
from pydantic import BaseModel, ValidationError

from core.models import Project, Resource
from core.schemas.owl import OntologyHeader
from core.schemas.skos import BROADER, CONCEPT, ConceptScheme
from core.services.errors import Conflict, ErrorItem, Invalid, NotFound
from core.services.graph import GraphService

# Header fields stored as Project columns, with the column value meaning "not set".
COLUMNS = {"title": {}, "description": {}, "license": ""}


@dataclass(frozen=True)
class HeaderKind:
    """The header model of one project kind and the codes its refusals carry (ADR-0027)."""

    model: type[BaseModel]
    message: str
    not_found: str
    invalid: str


SCHEME = HeaderKind(
    ConceptScheme, "Only vocabulary projects have a concept scheme.", "scheme.not_vocabulary", "scheme.invalid"
)
ONTOLOGY = HeaderKind(
    OntologyHeader, "Only ontology projects have an ontology header.", "header.not_ontology", "header.invalid"
)
KINDS = {Project.Kind.VOCABULARY: SCHEME, Project.Kind.ONTOLOGY: ONTOLOGY}


class ProjectHeaderService:
    """One header kind (`SCHEME` or `ONTOLOGY`); every method refuses projects of another kind (profiles inherit the ontology
    header model but are not ontology projects). Authorization is done by the caller through ProjectPermissions (core/api/headers.py)."""

    def __init__(self, kind: HeaderKind = SCHEME):
        self.kind = kind

    def require_kind(self, project: Project) -> None:
        if KINDS.get(project.kind) is not self.kind:
            raise NotFound(self.kind.message, code=self.kind.not_found)

    @staticmethod
    def project_fields(clean: dict) -> dict:
        """Validated header data → Project columns (title, description, license) and `metadata` (the rest)."""
        rest = dict(clean)
        columns = {name: rest.pop(name, empty) for name, empty in COLUMNS.items()}
        return {**columns, "metadata": rest}

    def data(self, project: Project) -> dict:
        return self.data_of({name: getattr(project, name) for name in (*COLUMNS, "metadata")})

    def data_of(self, fields: dict) -> dict:
        """The header from project fields: a `Project`'s, or the `project` of a release snapshot (exports, WP-036)."""
        model = self.kind.model
        stored = {name: fields.get(name, empty) for name, empty in COLUMNS.items()}
        extra = {
            k: v for k, v in (fields.get("metadata") or {}).items() if k in model.model_fields and k not in COLUMNS
        }
        values = {k: v for k, v in {**stored, **extra}.items() if v != COLUMNS.get(k)}
        return model.model_validate(values).model_dump(mode="json", exclude_none=True)

    def get(self, project: Project) -> dict:
        """The header and the project revision it was read at (send it back with `update`)."""
        self.require_kind(project)
        return {"revision": project.revision, "data": self.data(project)}

    @transaction.atomic
    def update(self, project: Project, data: dict, revision: int) -> dict:
        """Full replacement (PUT) based on `revision` (ADR-0024): a newer one → 409 `header.stale` with `current`.
        Refused for frozen projects (read-only, ADR-0020)."""
        self.require_kind(project)
        project = Project.objects.select_for_update().get(pk=project.pk)
        if project.origin == Project.Origin.FROZEN:
            raise Conflict("Frozen projects are read-only.", code="project.frozen")
        if revision != project.revision:
            raise Conflict(
                "The description was changed by someone else.",
                extra={"current": self.get(project)},
                code="header.stale",
            )
        try:
            clean = self.kind.model.model_validate(data).model_dump(mode="json", exclude_none=True)
        except ValidationError as exc:
            raise Invalid(
                "Invalid project description.", ErrorItem.from_validation(exc), code=self.kind.invalid
            ) from None
        for name, value in self.project_fields(clean).items():
            setattr(project, name, value)
        project.revision = F("revision") + 1
        project.save(update_fields=[*COLUMNS, "metadata", "revision", "updated_at"])
        project.refresh_from_db()
        return self.get(project)

    # --- derived properties of a concept scheme (ADR-0011), for exports --------------------------
    @staticmethod
    def in_scheme(project: Project):
        """Every concept of the project is skos:inScheme of its scheme."""
        return Resource.objects.filter(project=project, type=CONCEPT)

    @staticmethod
    def top_concepts(project: Project):
        """skos:hasTopConcept: the concepts without broader."""
        return GraphService(BROADER).roots(project, CONCEPT)
