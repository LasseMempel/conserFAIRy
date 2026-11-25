"""Downloads of a project's entries (WP-036 D2, Q151): `/rdf` is the current state, `/releases/{version}/rdf` a release snapshot;
the project kind chooses the writer (vocabularies: SKOS + CSV, ontologies: OWL; other kinds and formats answer 422
`export.wrong_kind`). Read permission as the project (`ProjectService.get` first), open to anonymous visitors of public projects
and throttled for them; the current state is cached only after the permission check."""

from typing import Literal

from django.http import HttpRequest
from ninja import Path, Router

from core.api.exports import download
from core.api.throttles import ANONYMOUS_EXPORTS
from core.schemas.releases import VERSION_PATTERN
from core.services.project_rdf import ProjectRdfService
from core.services.projects import ProjectService

router = Router(tags=["exports"])
DownloadFormat = Literal["ttl", "jsonld", "xml", "csv"]  # the writer of the kind accepts its own (422 else)


def _service(request: HttpRequest, slug: str) -> ProjectRdfService:
    project, _ = ProjectService(request.user).get(slug)
    return ProjectRdfService(project, request.user)


@router.get("/{slug}/rdf", auth=None, response={200: None}, throttle=ANONYMOUS_EXPORTS)
def project_rdf(request: HttpRequest, slug: str, format: DownloadFormat = "ttl"):
    """The project's entries as they are now (what every reader of the project sees)."""
    return download(_service(request, slug).live(format), format, slug)


@router.get("/{slug}/releases/{version}/rdf", auth=None, response={200: None}, throttle=ANONYMOUS_EXPORTS)
def release_rdf(
    request: HttpRequest,
    slug: str,
    version: str = Path(..., pattern=rf"^{VERSION_PATTERN.pattern}$"),
    format: DownloadFormat = "ttl",
):
    """The entries of a release, exactly as released."""
    return download(_service(request, slug).release(version, format), format, slug, version)
