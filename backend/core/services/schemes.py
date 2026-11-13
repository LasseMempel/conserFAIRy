"""The concept scheme of a vocabulary project (ADR-0011, ADR-0016): stored on the Project, validated by ConceptScheme."""
from django.db import transaction
from django.db.models import F
from pydantic import ValidationError

from core.models import Project, Resource
from core.schemas.skos import BROADER, CONCEPT, ConceptScheme
from core.services.errors import Conflict, ErrorItem, Invalid, NotFound
from core.services.graph import GraphService

# ConceptScheme fields stored as Project columns, with the column value meaning "not set".
COLUMNS = {"title": {}, "description": {}, "license": ""}


class ConceptSchemeService:
    """Authorization is done by the caller through ProjectPermissions (see core/api/schemes.py)."""

    @staticmethod
    def require_vocabulary(project: Project) -> None:
        if project.kind != Project.Kind.VOCABULARY:
            raise NotFound("Only vocabulary projects have a concept scheme.", code="scheme.not_vocabulary")

    @staticmethod
    def project_fields(clean: dict) -> dict:
        """Validated ConceptScheme data → Project columns (title, description, license) and `metadata` (the rest)."""
        rest = dict(clean)
        columns = {name: rest.pop(name, empty) for name, empty in COLUMNS.items()}
        return {**columns, "metadata": rest}

    def get(self, project: Project) -> dict:
        self.require_vocabulary(project)
        stored = {name: getattr(project, name) for name in COLUMNS}
        extra = {k: v for k, v in project.metadata.items() if k in ConceptScheme.model_fields and k not in COLUMNS}
        values = {k: v for k, v in {**stored, **extra}.items() if v != COLUMNS.get(k)}
        return ConceptScheme.model_validate(values).model_dump(mode="json", exclude_none=True)

    @transaction.atomic
    def update(self, project: Project, data: dict) -> dict:
        """Full replacement (PUT). Refused for frozen projects (read-only, ADR-0020)."""
        self.require_vocabulary(project)
        if project.origin == Project.Origin.FROZEN:
            raise Conflict("Frozen projects are read-only.", code="project.frozen")
        try:
            clean = ConceptScheme.model_validate(data).model_dump(mode="json", exclude_none=True)
        except ValidationError as exc:
            raise Invalid("Invalid concept scheme.", ErrorItem.from_validation(exc), code="scheme.invalid") from None
        for name, value in self.project_fields(clean).items():
            setattr(project, name, value)
        project.revision = F("revision") + 1
        project.save(update_fields=[*COLUMNS, "metadata", "revision", "updated_at"])
        project.refresh_from_db()
        return self.get(project)

    # --- derived properties (ADR-0011), for exports --------------------------
    @staticmethod
    def in_scheme(project: Project):
        """Every concept of the project is skos:inScheme of its scheme."""
        return Resource.objects.filter(project=project, type=CONCEPT)

    @staticmethod
    def top_concepts(project: Project):
        """skos:hasTopConcept: the concepts without broader."""
        return GraphService(BROADER).roots(project, CONCEPT)
