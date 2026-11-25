"""Downloads of a project (WP-036 D2, WP-047 D1, Q151): `/rdf` is the current state, `/releases/{version}/rdf` a release
snapshot, for every kind (vocabularies: SKOS + CSV, ontologies: OWL + RDF/XML, forms: SHACL, documentation: the records; other
formats answer 422 `export.wrong_kind`). Files are named `<slug>[-<version>].<kind>.<ext>` (D2). Read permission as the project
(`ProjectService.get` first), open to anonymous visitors of public projects and throttled for them; the current state is cached
only after the permission check, a form's current state carries the ETag of its profile instead (304 on `If-None-Match`)."""

from typing import Literal

from django.http import HttpRequest
from ninja import Path, Router, Status

from core.api.exports import download
from core.api.throttles import ANONYMOUS_EXPORTS
from core.schemas.releases import VERSION_PATTERN
from core.services.project_rdf import ProjectRdfService
from core.services.projects import ProjectService

router = Router(tags=["exports"])
DownloadFormat = Literal["ttl", "jsonld", "xml", "csv"]  # the download of the kind accepts its own (422 else)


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
    version: str = Path(..., pattern=rf"^{VERSION_PATTERN.pattern}$"),
    format: DownloadFormat = "ttl",
):
    """The project as released, exactly (immutable snapshot)."""
    service = _service(request, slug)
    return download(service.release(version, format), format, slug, version, kind=service.NAME)
