"""Building on other ontologies (WP-053) under /api/projects/{slug}/imports. Logic lives in core.services.ontology_reuse.

Writes need an editor of the reusing project; the imported project must be readable, else it answers 404 like a missing one.
"""

from django.http import HttpRequest
from ninja import Router, Status
from ninja.security import SessionAuth

from core.models import Release
from core.schemas.fields import HttpUri
from core.schemas.projects import ImportedRelease, ReleaseRef, ReusedElementsIn
from core.schemas.resources import ResourceOut
from core.services.identifiers import UriBuilder
from core.services.ontology_reuse import OntologyReuseService
from core.services.projects import ProjectService
from core.services.resources import ResourceService

session = SessionAuth()
router = Router(tags=["projects"])


def _service(request: HttpRequest, slug: str) -> OntologyReuseService:
    projects = ProjectService(request.user)
    project, perms = projects.get(slug)
    projects.require(perms.can_edit())
    return OntologyReuseService(project, request.user)


def _imported_out(release: Release) -> dict:
    return {
        "project": release.project.slug,
        "version": release.version,
        "title": release.project.title,
        "version_iri": UriBuilder().version_uri(release),
    }


@router.post("/{slug}/imports", response={201: ImportedRelease}, auth=session)
def add_import(request: HttpRequest, slug: str, payload: ReleaseRef):
    service = _service(request, slug)
    return Status(201, _imported_out(service.add_import(service.release(payload.project, payload.version))))


@router.delete("/{slug}/imports/{project}", response={204: None}, auth=session)
def remove_import(request: HttpRequest, slug: str, project: str):
    service = _service(request, slug)
    service.remove_import(service.imported(project))
    return Status(204, None)


@router.post("/{slug}/imports/{project}/elements", response=list[ResourceOut], auth=session)
def add_reused_elements(request: HttpRequest, slug: str, project: str, payload: ReusedElementsIn):
    """The new read-only copies (chosen elements and the superclasses they bring); elements already taken are skipped."""
    service = _service(request, slug)
    return [ResourceService.describe(r) for r in service.add_elements(service.imported(project), payload.uris)]


@router.delete("/{slug}/imports/{project}/elements", response={204: None}, auth=session)
def remove_reused_element(request: HttpRequest, slug: str, project: str, uri: HttpUri):
    service = _service(request, slug)
    service.remove_element(service.imported(project), uri)
    return Status(204, None)
