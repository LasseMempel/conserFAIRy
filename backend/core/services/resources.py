"""Resource writes (WP-011): validation, link maintenance, hierarchy rules, revision counter.

Authorization is done by the caller through ProjectPermissions (see core/api/resources.py).
"""

from datetime import datetime

from django.db import transaction
from django.db.models import F
from pydantic import ValidationError

from core.models import Project, Resource, ResourceLink
from core.schemas.owl import DATATYPE_PROPERTY, OBJECT_PROPERTY
from core.schemas.refs import Ref
from core.schemas.registry import compact, expand, registry
from core.services.errors import Conflict, ErrorItem, Invalid, NotFound
from core.services.graph import GraphService
from core.services.hierarchy_cycles import HierarchyCycles
from core.services.identifiers import NotationGenerator, UriBuilder, is_absolute_uri
from core.services.links import LinkBuilder
from core.services.profile_tree import local_name
from core.services.properties import PropertyRules
from core.services.releases import ReleaseService
from core.services.versions import BaseVersion


# The only type change an update may make, and only before the first release (WP-146, WP-124 D4).
CHANGEABLE_TYPES = frozenset({DATATYPE_PROPERTY, OBJECT_PROPERTY})


def _label(data: dict, local_id: str = "") -> dict | str:
    """The name of a resource in messages (ADR-0027 `label`): its label map, else the last segment of its id."""
    return data.get("prefLabel") or data.get("label") or local_name(local_id) or local_id


class ResourceService:
    def __init__(self, project: Project, user=None):
        self.project = project
        self.user = user if getattr(user, "is_authenticated", False) else None

    # --- reads -------------------------------------------------------------
    def get(self, local_id: str) -> Resource:
        resource = Resource.objects.filter(project=self.project, local_id=local_id).first()
        if resource is None:
            raise NotFound("Resource not found.", code="resource.not_found")
        return resource

    @staticmethod
    def describe(resource: Resource) -> dict:
        """A resource as the API returns it (`ResourceOut`)."""
        return {
            "local_id": resource.local_id,
            "uri": UriBuilder().resource_uri(resource),
            "type": compact(resource.type),
            "status": resource.status,
            "data": resource.data,
            "replaced_by": resource.replaced_by,
            "created_at": resource.created_at,
            "updated_at": resource.updated_at,
        }

    def _locked(self, local_id: str, base: datetime | None) -> Resource:
        """The resource row, locked for this transaction and checked against the `updated_at` the client read (ADR-0024).
        `base` None: a server-side write without a client copy (the API always sends one)."""
        resource = Resource.objects.select_for_update().filter(project=self.project, local_id=local_id).first()
        if resource is None:
            raise NotFound("Resource not found.", code="resource.not_found")
        if base is not None and not BaseVersion.matches(resource.updated_at, base):
            raise Conflict(
                "This entry was changed by someone else.",
                extra={"current": self.describe(resource)},
                code="resource.stale",
            )
        return resource

    # --- validation --------------------------------------------------------
    @staticmethod
    def validate(type_iri: str, data: dict) -> dict:
        try:
            model = registry.resource_model_for(type_iri)
        except KeyError as exc:
            raise Invalid(str(exc.args[0]), code="resource.unknown_type") from None
        try:
            return model.model_validate(data).model_dump(mode="json", exclude_none=True)
        except ValidationError as exc:
            raise Invalid("Invalid resource data.", ErrorItem.from_validation(exc), code="resource.invalid") from None

    def _local_resolver(self, batch: dict[str, Resource] | None = None):
        def resolve(local_id: str) -> Resource | None:
            if batch and local_id in batch:
                return batch[local_id]
            return Resource.objects.filter(project=self.project, local_id=local_id).first()

        return resolve

    def _write_links(self, resource: Resource, data: dict, batch: dict[str, Resource] | None = None) -> None:
        links, errors = LinkBuilder(self.project, self._local_resolver(batch), self.user).build(resource, data)
        if errors:
            raise Invalid("Invalid references.", errors, code="resource.references")
        hierarchy = registry.hierarchy_property(resource.type)
        if hierarchy is not None:
            graph = GraphService(hierarchy.iri)
            for link in links:
                if (
                    link.property == hierarchy.iri
                    and link.target is not None
                    and graph.would_create_cycle(resource, link.target)
                ):
                    raise Invalid(
                        "Invalid hierarchy.",
                        [
                            ErrorItem(
                                f"{hierarchy.name}: {link.target.local_id!r} would create a cycle",
                                "resource.cycle",
                                {"label": _label(link.target.data, link.target.local_id)},
                            )
                        ],
                        code="resource.hierarchy",
                    )
        ResourceLink.objects.filter(source=resource).delete()
        ResourceLink.objects.bulk_create(links)

    def _lock_project(self) -> None:
        """Every write that locks resource rows takes the project row first, so the order is project → resource → inverse partners
        (WP-150) and a write never waits for the project while holding a resource another write needs."""
        Project.objects.select_for_update().get(pk=self.project.pk)

    def _bump_revision(self) -> None:
        Project.objects.filter(pk=self.project.pk).update(revision=F("revision") + 1)

    # --- writes ------------------------------------------------------------
    def _require_resources(self) -> None:
        """Documentation projects hold records only, written through RecordService; reads stay (WP-075 D3)."""
        if self.project.kind == Project.Kind.DOCUMENTATION:
            raise NotFound("Documentation projects hold records only.", code="resource.records_only")

    def _require_writable(self) -> None:
        """Frozen projects are read-only for everyone (ADR-0020); importers fill them through bulk_create."""
        self._require_resources()
        if self.project.origin == Project.Origin.FROZEN:
            raise Conflict("Frozen projects are read-only.", code="project.frozen")

    def _foreign(self, local_id: str) -> bool:
        """Imported elements of a reused project keep their canonical URIs and are not owned by it (ADR-0020)."""
        return self.project.origin == Project.Origin.REUSED and is_absolute_uri(local_id)

    def _local_id(self, local_id: str | None, clean: dict) -> str:
        """API creates mint a notation (= local id, not stored in data) in every mode (ADR-0020).
        Kept original URIs as local ids come only from importers (bulk_create)."""
        notation = clean.pop("notation", None)
        if local_id and notation and notation != local_id:
            raise Invalid(
                "Invalid notation.",
                [ErrorItem("notation: must equal local_id (it is derived from it)", "resource.notation_mismatch")],
                code="resource.notation",
            )
        chosen = local_id or notation
        return NotationGenerator.validate(chosen) if chosen else NotationGenerator().generate(self.project)

    @transaction.atomic
    def create(self, type_iri: str, local_id: str | None, data: dict) -> Resource:
        self._require_writable()
        type_iri = expand(type_iri)
        clean = PropertyRules.clean(type_iri, self.validate(type_iri, data))
        local_id = self._local_id(local_id, clean)
        if Resource.objects.filter(project=self.project, local_id=local_id).exists():
            raise Conflict(
                f"A resource {local_id!r} already exists in this project.",
                code="resource.exists",
                params={"id": local_id},
            )
        resource = Resource.objects.create(
            project=self.project, type=type_iri, local_id=local_id, data=clean, created_by=self.user
        )
        self._write_links(resource, clean)
        self._bump_revision()
        return resource

    def _new_type(self, resource: Resource, type_iri: str | None) -> str:
        """The type the update leaves: a property in no release of any version may switch between value and relation
        (WP-146 D1); every other change is refused."""
        target = expand(type_iri) if type_iri else resource.type
        if target == resource.type:
            return target
        if not {target, resource.type} <= CHANGEABLE_TYPES:
            raise Conflict("Only a property can change between value and relation.", code="resource.type_fixed")
        if ReleaseService.contains(self.project, resource.local_id):
            raise Conflict(
                "This property is part of a release; replace it by a new property instead.",
                code="resource.type_released",
            )
        return target

    @transaction.atomic
    def update(
        self,
        local_id: str,
        data: dict,
        new_local_id: str | None = None,
        *,
        base: datetime | None = None,
        type_iri: str | None = None,
    ) -> Resource:
        self._require_writable()
        if self._foreign(local_id):
            raise Conflict(
                "Reused elements are read-only; extend them with own subclasses or properties (ADR-0014).",
                code="resource.reused_read_only",
            )
        self._lock_project()
        resource = self._locked(local_id, base)
        if new_local_id is not None and new_local_id != local_id:
            raise Conflict("local_id is fixed once the resource exists.", code="resource.id_fixed")
        old_type, before = resource.type, resource.data
        resource.type = self._new_type(resource, type_iri)
        clean = PropertyRules.clean(resource.type, self.validate(resource.type, data), old_type)
        if not is_absolute_uri(local_id) and clean.pop("notation", local_id) != local_id:
            raise Conflict("The notation is fixed once the resource exists.", code="resource.notation_fixed")
        self._write_links(resource, clean)
        resource.data = clean
        resource.save(update_fields=["type", "data", "updated_at"])
        PropertyRules(self).follow(resource, before, old_type)
        self._bump_revision()
        return resource

    @transaction.atomic
    def deprecate(self, local_id: str, replaced_by: dict | None = None, *, base: datetime | None = None) -> Resource:
        """replaced_by: `{"ref": local_id}` (this project) or `{"uri": …}`; mirrored as dcterms:isReplacedBy (ADR-0020)."""
        self._require_writable()
        if self._foreign(local_id):
            raise Conflict(
                "Reused elements are never deprecated; remove them instead (ADR-0020).",
                code="resource.reused_not_deprecated",
            )
        self._lock_project()
        resource = self._locked(local_id, base)
        if replaced_by and replaced_by.get("ref") == local_id:
            raise Invalid(
                "Invalid replacement.",
                [
                    ErrorItem(
                        "replaced_by: a resource cannot replace itself",
                        "import.replaces_itself",
                        {"label": _label(resource.data, local_id)},
                    )
                ],
                code="resource.replacement",
            )
        resource.status = Resource.Status.DEPRECATED
        resource.replaced_by = replaced_by or None
        self._write_links(resource, resource.data)
        resource.save(update_fields=["status", "replaced_by", "updated_at"])
        self._bump_revision()
        return resource

    @transaction.atomic
    def delete(self, local_id: str) -> None:
        """Only unpublished resources can be deleted; published ones are deprecated. Reused elements can always be
        removed: the next release does not contain them, older ones keep them (ADR-0020)."""
        self._require_writable()
        self._lock_project()
        resource = self.get(local_id)
        if not self._foreign(local_id) and ReleaseService.contains(self.project, local_id):
            raise Conflict("This resource is part of a release; deprecate it instead.", code="resource.released")
        # Only referrers of this project block and are named: other projects' links are detached (WP-072 D9, D10).
        referrers = list(
            GraphService.referrers(resource).filter(project=self.project).values_list("local_id", flat=True)[:50]
        )
        if referrers:
            raise Conflict(
                "Other resources still reference this one; deprecate it instead.", referrers, code="resource.referenced"
            )
        GraphService.detach_foreign_links(self.project, resource)
        resource.delete()
        self._bump_revision()

    def clean_batch(
        self, items: list[tuple[str, str, dict]], deprecations: dict[str, dict | None] | None = None, fresh: bool = True
    ) -> tuple[list[tuple[str, str, dict]], dict[str, dict | None]]:
        """Validate a batch of (type, local_id, data) as importers hand it over: data, replacement refs (ADR-0018), notations,
        unique ids (`fresh`: also not yet in the project) and hierarchy cycles within the batch. Raises Invalid with all errors."""
        deprecations = dict(deprecations or {})
        names = {local_id: _label(data, local_id) for _, local_id, data in items}
        cleaned, errors = [], []
        for type_iri, local_id, data in items:
            try:
                cleaned.append((expand(type_iri), local_id, self.validate(type_iri, data)))
            except Invalid as exc:
                errors += [
                    item.about(local_id, names[local_id]) for item in exc.items or [ErrorItem(exc.message, exc.code)]
                ]
        for local_id, ref in deprecations.items():  # same Ref check as the deprecate endpoint (ADR-0018)
            try:
                deprecations[local_id] = Ref.model_validate(ref).model_dump(exclude_none=True) if ref else None
            except ValidationError as exc:
                name = names.get(local_id, local_name(local_id))
                errors += [item.about(f"{local_id}: replaced_by", name) for item in ErrorItem.from_validation(exc)]
        for _, lid, data in cleaned:
            if is_absolute_uri(lid):  # kept original URI (frozen/continued imports)
                continue
            data.pop("notation", None)
            try:
                NotationGenerator.validate(lid, allow_legacy=True)
            except Invalid as exc:
                errors += [item.about(lid, names[lid]) for item in exc.items]
        ids = [lid for _, lid, _ in cleaned]
        if len(set(ids)) != len(ids) or (
            fresh and Resource.objects.filter(project=self.project, local_id__in=ids).exists()
        ):
            errors.append(ErrorItem("duplicate local ids in the batch or in the project", "import.duplicate_ids"))
        errors += HierarchyCycles(_label).within(cleaned)
        if errors:
            raise Invalid("Import rejected.", errors[:200], code="import.rejected")
        return cleaned, deprecations

    @transaction.atomic
    def bulk_create(
        self, items: list[tuple[str, str, dict]], deprecations: dict[str, dict | None] | None = None
    ) -> int:
        """Create many resources at once (importers). Parents may appear in any order within the batch.

        deprecations: local_id → replaced_by reference (or None) for resources imported as deprecated (ADR-0020).
        """
        self._require_resources()
        cleaned, deprecations = self.clean_batch(items, deprecations)
        errors: list[ErrorItem] = []
        resources = Resource.objects.bulk_create(
            [
                Resource(
                    project=self.project,
                    type=t,
                    local_id=lid,
                    data=d,
                    created_by=self.user,
                    status=Resource.Status.DEPRECATED if lid in deprecations else Resource.Status.ACTIVE,
                    replaced_by=deprecations.get(lid),
                )
                for t, lid, d in cleaned
            ],
            batch_size=2000,
        )
        batch = {r.local_id: r for r in resources}
        builder = LinkBuilder(self.project, self._local_resolver(batch), self.user)
        links = []
        for resource in resources:
            built, link_errors = builder.build(resource, resource.data)
            links += built
            errors += [
                ErrorItem(e).about(resource.local_id, _label(resource.data, resource.local_id)) for e in link_errors
            ]
        if errors:
            raise Invalid("Import rejected.", errors[:200], code="import.rejected")
        ResourceLink.objects.bulk_create(links, batch_size=5000)
        self._bump_revision()
        return len(resources)
