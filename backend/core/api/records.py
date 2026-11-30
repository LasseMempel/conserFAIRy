"""Record endpoints under /api/projects/{slug}/records (WP-024, WP-148). Logic lives in core.services.records.

Reads follow the project's visibility (private: members only, 404 otherwise); writes need `can_edit`. A record is addressed by
its notation (ADR-0031 § 1), checked against `NOTATION_PATTERN`; it is looked up in the project of `slug` only.
`search_router` (/api/records) searches across projects (WP-139); its visibility rules live in `RecordSearch`.
"""

import hashlib
from typing import Literal

from django.http import HttpRequest, JsonResponse
from ninja import Path, Query, Router, Status
from ninja.pagination import LimitOffsetPagination, paginate
from ninja.security import SessionAuth

from core.api.throttles import ANONYMOUS_SEARCH
from core.schemas.connections import ConnectionsOut
from core.schemas.resources import DeprecateIn
from core.schemas.records import RecordIn, RecordOut, RecordSearchGroup, RecordUpdate
from core.services.profile_schema import SCHEMA_VERSION, ProfileSchemaBuilder
from core.services.entry_connections import ConnectionsService
from core.services.projects import ProjectService
from core.services.identifiers import NOTATION_PATTERN
from core.services.record_search import RecordSearch
from core.services.records import RecordService

session = SessionAuth()
router = Router(tags=["records"])
search_router = Router(tags=["records"])
CLASS = Query(
    None,
    alias="class",
    max_length=2000,
    description="Class IRI of the class form (required; missing or unknown: 422 `record.class_unknown`)",
)
NOTATION = Path(..., pattern=NOTATION_PATTERN, description="Notation of the record")


def _service(request: HttpRequest, slug: str, write: bool = False) -> RecordService:
    projects = ProjectService(request.user)
    project, perms = projects.get(slug)
    if write:
        projects.require(perms.can_edit())
    return RecordService(project, request.user)


class _DescribedPage:
    """A record queryset that the paginator counts and slices; only the requested page is described (labels, creators)."""

    def __init__(self, service: RecordService, issues: str | None, type_iri: str | None, q: str | None, status: str):
        self.service, self.names = service, service.names()
        self.records = service.records(issues, type_iri, q, self.names, status)

    def __len__(self) -> int:
        return self.records.count()

    def __getitem__(self, page: slice) -> list[dict]:
        return [self.service.describe(record, self.names) for record in self.records[page]]


@router.get("/{slug}/records", response=list[RecordOut], auth=None)
@paginate(LimitOffsetPagination)
def list_records(
    request: HttpRequest,
    slug: str,
    issues: Literal["violation", "warning", "none"] | None = None,
    type: str | None = Query(None, max_length=2000, description="Class IRI of the records"),
    q: str | None = Query(None, min_length=1, max_length=200, description="Part of the notation or name (D9)"),
    status: Literal["active", "deprecated", "all"] = Query(
        "active", description="Replaced records are hidden unless asked for (WP-141 D3)"
    ),
):
    service = _service(request, slug)
    return _DescribedPage(service, issues, type, q, status)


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
    schema = getattr(ProfileSchemaBuilder(form.fields, form.pages, form.groups), kind)()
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


@search_router.get("/search", response=list[RecordSearchGroup], auth=None, throttle=ANONYMOUS_SEARCH)
def search_records(
    request: HttpRequest,
    q: str = Query(..., min_length=2, max_length=200, description="Part of the name or notation"),
    cls: str = Query(
        ..., alias="class", max_length=2000, description="Class IRI; its subclasses match too; empty: every class form"
    ),
    slug: str | None = Query(None, max_length=40, description="The project being documented: its records come first"),
):
    """Things to pick (WP-139, ADR-0028 § 6): this project, then readable documentation projects, then public ones; private
    projects of others are never searched, replaced records never offered. Anonymous calls are throttled per client (Q126)."""
    return RecordSearch(request.user).search(q, cls, slug)


@router.post("/{slug}/records", response={201: RecordOut}, auth=session)
def create_record(request: HttpRequest, slug: str, payload: RecordIn):
    service = _service(request, slug, write=True)
    record = service.create(payload.data, payload.class_, payload.notation)
    return Status(201, service.describe(record, service.names(), linked=True))


@router.get("/{slug}/records/{record_id}/connections", response=ConnectionsOut, auth=None)
def record_connections(request: HttpRequest, slug: str, record_id: str = NOTATION):
    """Entries of other readable projects that link to this record, by relation (WP-140)."""
    return ConnectionsService(request.user).of(_service(request, slug).get(record_id))


@router.post("/{slug}/records/{record_id}/deprecate", response=RecordOut, auth=session)
def deprecate_record(request: HttpRequest, slug: str, payload: DeprecateIn, record_id: str = NOTATION):
    """No longer in use, optionally replaced (ADR-0031 § 4–5); the same rules as `deprecate_resource`, editors and owners."""
    service = _service(request, slug, write=True)
    replaced_by = payload.replaced_by.model_dump(exclude_none=True) if payload.replaced_by else None
    record = service.deprecate(record_id, replaced_by, payload.updated_at)
    return service.describe(record, service.names(), linked=True)


@router.get("/{slug}/records/{record_id}", response=RecordOut, auth=None)
def get_record(request: HttpRequest, slug: str, record_id: str = NOTATION):
    service = _service(request, slug)
    return service.describe(service.get(record_id), service.names(), linked=True)


@router.put("/{slug}/records/{record_id}", response=RecordOut, auth=session)
def update_record(request: HttpRequest, slug: str, payload: RecordUpdate, record_id: str = NOTATION):
    service = _service(request, slug, write=True)
    return service.describe(service.update(record_id, payload.data, payload.updated_at), service.names(), linked=True)


@router.delete("/{slug}/records/{record_id}", response={204: None}, auth=session)
def delete_record(request: HttpRequest, slug: str, record_id: str = NOTATION):
    _service(request, slug, write=True).delete(record_id)
    return Status(204, None)
