"""Reads, row locks and write guards shared by the resource writes (split from ResourceService in WP-152)."""

from datetime import datetime

from django.db.models import F
from pydantic import ValidationError

from core.models import Project, Resource
from core.schemas.registry import compact, registry
from core.services.errors import Conflict, ErrorItem, Invalid, NotFound
from core.services.identifiers import UriBuilder, is_absolute_uri
from core.services.profile_tree import local_name
from core.services.versions import BaseVersion


def _label(data: dict, local_id: str = "") -> dict | str:
    """The name of a resource in messages (ADR-0027 `label`): its label map, else the last segment of its id."""
    return data.get("prefLabel") or data.get("label") or local_name(local_id) or local_id


class ResourceGuards:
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
