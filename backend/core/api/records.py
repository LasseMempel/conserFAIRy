"""Record endpoints under /api/projects/{slug}/records (WP-024). Logic lives in core.services.records.

Reads follow the project's visibility (private: members only, 404 otherwise); writes need `can_edit`.
"""
import uuid
from typing import Literal

from django.http import HttpRequest, JsonResponse
from ninja import Query, Router, Status
from ninja.pagination import LimitOffsetPagination, paginate
from ninja.security import SessionAuth

from core.schemas.records import RecordIn, RecordOut, RecordUpdate
from core.services.profile_schema import SCHEMA_VERSION, ProfileSchemaBuilder
from core.services.projects import ProjectService
from core.services.records import RecordService

session = SessionAuth()
router = Router(tags=["records"])


def _service(request: HttpRequest, slug: str, write: bool = False) -> RecordService:
    projects = ProjectService(request.user)
    project, perms = projects.get(slug)
    if write:
        projects.require(perms.can_edit())
    return RecordService(project, request.user)


class _DescribedPage:
    """A record queryset that the paginator counts and slices; only the requested page is described (labels, creators)."""

    def __init__(self, service: RecordService, records):
        self.service, self.records, self.keys = service, records, service.label_keys()

    def __len__(self) -> int:
        return self.records.count()

    def __getitem__(self, page: slice) -> list[dict]:
        return [self.service.describe(record, self.keys) for record in self.records[page]]


@router.get("/{slug}/records", response=list[RecordOut], auth=None)
@paginate(LimitOffsetPagination)
def list_records(request: HttpRequest, slug: str, issues: Literal["warning", "info", "none"] | None = None,
                 type: str | None = Query(None, max_length=2000, description="Class IRI of the records")):
    service = _service(request, slug)
    return _DescribedPage(service, service.records(issues, type))


@router.get("/{slug}/records/schema", response={200: dict, 304: None}, auth=None)
def record_schema(request: HttpRequest, slug: str, kind: Literal["structure", "conformance", "ui"] = "structure"):
    """The schemas of the pinned profile release (ADR-0017); ETag by release, so a re-pin changes it."""
    service = _service(request, slug)
    profile = service.profile()
    etag = f'"{slug}-{profile.release.pk}-{kind}-v{SCHEMA_VERSION}"'
    if request.headers.get("If-None-Match") == etag:
        return Status(304, None)
    schema = getattr(ProfileSchemaBuilder(profile.fields, profile.groups), kind)()
    response = JsonResponse(schema)
    response["ETag"] = etag
    return response


@router.get("/{slug}/records/identifiers", response=list[str], auth=None)
def record_identifiers(request: HttpRequest, slug: str, cls: str = Query(..., alias="class", max_length=2000),
                       q: str = Query(..., min_length=2, max_length=200)):
    """Identifiers already used in this project's reference fields to `class`, best matches first (WP-024 D4)."""
    return _service(request, slug).identifiers(cls, q)


@router.post("/{slug}/records", response={201: RecordOut}, auth=session)
def create_record(request: HttpRequest, slug: str, payload: RecordIn):
    service = _service(request, slug, write=True)
    return Status(201, service.describe(service.create(payload.data), service.label_keys()))


@router.get("/{slug}/records/{record_id}", response=RecordOut, auth=None)
def get_record(request: HttpRequest, slug: str, record_id: uuid.UUID):
    service = _service(request, slug)
    return service.describe(service.get(str(record_id)), service.label_keys())


@router.put("/{slug}/records/{record_id}", response=RecordOut, auth=session)
def update_record(request: HttpRequest, slug: str, record_id: uuid.UUID, payload: RecordUpdate):
    service = _service(request, slug, write=True)
    return service.describe(service.update(str(record_id), payload.data, payload.updated_at), service.label_keys())


@router.delete("/{slug}/records/{record_id}", response={204: None}, auth=session)
def delete_record(request: HttpRequest, slug: str, record_id: uuid.UUID):
    _service(request, slug, write=True).delete(str(record_id))
    return Status(204, None)
