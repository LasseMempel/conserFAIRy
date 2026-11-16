"""Record endpoints under /api/projects/{slug}/records (WP-024, WP-148). Logic lives in core.services.records.

Reads follow the project's visibility (private: members only, 404 otherwise); writes need `can_edit`. A record is addressed by
its path `<word>/<id>` (D5), checked against `ADDRESS_PATTERN`; it is looked up in the project of `slug` only.
"""

import hashlib
from typing import Literal

from django.http import HttpRequest, JsonResponse
from ninja import Path, Query, Router, Status
from ninja.pagination import LimitOffsetPagination, paginate
from ninja.security import SessionAuth

from core.schemas.records import RecordIn, RecordOut, RecordUpdate
from core.services.profile_schema import SCHEMA_VERSION, ProfileSchemaBuilder
from core.services.projects import ProjectService
from core.services.record_addresses import ADDRESS_PATTERN
from core.services.records import RecordService

session = SessionAuth()
router = Router(tags=["records"])
CLASS = Query(
    None, alias="class", max_length=2000, description="Class IRI of the class form (default: the default class)"
)
ADDRESS = Path(..., pattern=ADDRESS_PATTERN, description="Record address `<word>/<id>`")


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
def list_records(
    request: HttpRequest,
    slug: str,
    issues: Literal["warning", "info", "none"] | None = None,
    type: str | None = Query(None, max_length=2000, description="Class IRI of the records"),
    q: str | None = Query(None, min_length=1, max_length=200, description="Part of the address or name (D9)"),
):
    service = _service(request, slug)
    return _DescribedPage(service, service.records(issues, type, q))


@router.get("/{slug}/records/schema", response={200: dict, 304: None}, auth=None)
def record_schema(
    request: HttpRequest,
    slug: str,
    kind: Literal["structure", "conformance", "ui"] = "structure",
    cls: str | None = CLASS,
):
    """The schemas of one class form of the pinned profile release (ADR-0017); ETag by release and class, so a re-pin changes it."""
    service = _service(request, slug)
    profile = service.profile()
    form = profile.form(cls)
    digest = hashlib.sha256(form.class_uri.encode()).hexdigest()[:16]
    etag = f'"{slug}-{profile.release.pk}-{digest}-{kind}-v{SCHEMA_VERSION}"'
    if request.headers.get("If-None-Match") == etag:
        return Status(304, None)
    schema = getattr(ProfileSchemaBuilder(form.fields, form.groups), kind)()
    response = JsonResponse(schema)
    response["ETag"] = etag
    return response


@router.get("/{slug}/records/identifiers", response=list[str], auth=None)
def record_identifiers(
    request: HttpRequest,
    slug: str,
    cls: str = Query(..., alias="class", max_length=2000),
    q: str = Query(..., min_length=2, max_length=200),
):
    """Identifiers already used in this project's reference fields to `class`, best matches first (WP-024 D4)."""
    return _service(request, slug).identifiers(cls, q)


@router.post("/{slug}/records", response={201: RecordOut}, auth=session)
def create_record(request: HttpRequest, slug: str, payload: RecordIn):
    service = _service(request, slug, write=True)
    return Status(
        201, service.describe(service.create(payload.data, payload.class_), service.label_keys(), linked=True)
    )


@router.get("/{slug}/records/{path:record_id}", response=RecordOut, auth=None)
def get_record(request: HttpRequest, slug: str, record_id: str = ADDRESS):
    service = _service(request, slug)
    return service.describe(service.get(record_id), service.label_keys(), linked=True)


@router.put("/{slug}/records/{path:record_id}", response=RecordOut, auth=session)
def update_record(request: HttpRequest, slug: str, payload: RecordUpdate, record_id: str = ADDRESS):
    service = _service(request, slug, write=True)
    return service.describe(
        service.update(record_id, payload.data, payload.updated_at), service.label_keys(), linked=True
    )


@router.delete("/{slug}/records/{path:record_id}", response={204: None}, auth=session)
def delete_record(request: HttpRequest, slug: str, record_id: str = ADDRESS):
    _service(request, slug, write=True).delete(record_id)
    return Status(204, None)
