"""Downloads of a project (WP-036 D2, WP-047 D1, Q151): `/rdf` is the current state, `/releases/{version}/rdf` a release
snapshot, for every kind (vocabularies: SKOS + CSV, ontologies: OWL + RDF/XML, forms: SHACL, documentation: the records; other
formats answer 422 `export.wrong_kind`). Files are named `<slug>[-<version>].<kind>.<ext>` (D2). Read permission as the project
(`ProjectService.get` first), open to anonymous visitors of public projects and throttled for them; the current state is cached
only after the permission check, a form's current state carries the ETag of its profile instead (304 on `If-None-Match`).
One term, class or property: `/resources/item/rdf?id=` and `/releases/{version}/resources/item/rdf?id=` (WP-212, never cached);
one record: core/api/exports.py."""

from typing import Literal

from django.http import HttpRequest
from ninja import Query, Router, Status

from core.api.exports import VERSION, RdfFormat, download
from core.api.throttles import ANONYMOUS_EXPORTS
from core.services.entry_rdf import EntryRdfService
from core.services.identifiers import ENTRY_ID_PATTERN
from core.services.project_rdf import ProjectRdfService
from core.services.projects import ProjectService

router = Router(tags=["exports"])
DownloadFormat = Literal["ttl", "jsonld", "xml", "csv"]  # the download of the kind accepts its own (422 else)
ENTRY_ID = Query(..., alias="id", pattern=ENTRY_ID_PATTERN, description="Notation or kept URI of the entry")


def _service(request: HttpRequest, slug: str) -> ProjectRdfService:
    project, _ = ProjectService(request.user).get(slug)
    return ProjectRdfService(project, request.user)


@router.get("/{slug}/rdf", auth=None, response={200: None, 304: None}, throttle=ANONYMOUS_EXPORTS)
def project_rdf(request: HttpRequest, slug: str, format: DownloadFormat = "ttl"):
    """The project as it is now (what every reader of the project sees)."""
    service = _service(request, slug)
    etag = service.etag(format)
    if etag and request.headers.get("If-None-Match") == etag:
        return Status(304, None)
    response = download(service.live(format), format, slug, kind=service.NAME)
    if etag:
        response["ETag"] = etag
    return response


@router.get("/{slug}/releases/{version}/rdf", auth=None, response={200: None}, throttle=ANONYMOUS_EXPORTS)
def release_rdf(
    request: HttpRequest,
    slug: str,
    version: str = VERSION,
    format: DownloadFormat = "ttl",
):
    """The project as released, exactly (immutable snapshot)."""
    service = _service(request, slug)
    return download(service.release(version, format), format, slug, version, kind=service.NAME)


def _entries(request: HttpRequest, slug: str) -> EntryRdfService:
    project, _ = ProjectService(request.user).get(slug)
    return EntryRdfService(project)


@router.get("/{slug}/resources/item/rdf", auth=None, response={200: None}, throttle=ANONYMOUS_EXPORTS)
def entry_rdf(request: HttpRequest, slug: str, local_id: str = ENTRY_ID, format: RdfFormat = "ttl"):
    """One term, class or property as it is now."""
    service = _entries(request, slug)
    return download(service.live(local_id, format), format, slug, service.file_part(local_id), kind=service.NAME)


@router.get(
    "/{slug}/releases/{version}/resources/item/rdf", auth=None, response={200: None}, throttle=ANONYMOUS_EXPORTS
)
def release_entry_rdf(
    request: HttpRequest, slug: str, version: str = VERSION, local_id: str = ENTRY_ID, format: RdfFormat = "ttl"
):
    """One term, class or property as released: its snapshot row (Q153)."""
    service = _entries(request, slug)
    body = service.release(version, local_id, format)
    return download(body, format, slug, version, service.file_part(local_id), kind=service.NAME)
