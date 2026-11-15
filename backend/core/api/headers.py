"""Project header endpoints (WP-027, WP-040): `…/scheme` of vocabularies, `…/header` (`owl:Ontology`) of ontologies.
Logic lives in core.services.headers; every route checks the project kind."""

from django.http import HttpRequest
from ninja import Router
from ninja.security import SessionAuth

from core.schemas.projects import OntologyHeaderIn, OntologyHeaderOut, SchemeIn, SchemeOut
from core.services.headers import ONTOLOGY, SCHEME, HeaderKind, ProjectHeaderService
from core.services.projects import ProjectService

session = SessionAuth()
router = Router(tags=["headers"])


def _read(request: HttpRequest, slug: str, kind: HeaderKind) -> dict:
    project, _ = ProjectService(request.user).get(slug)
    return ProjectHeaderService(kind).get(project)


def _write(request: HttpRequest, slug: str, kind: HeaderKind, payload: SchemeIn | OntologyHeaderIn) -> dict:
    """Owners only (D1); the kind is checked before the role, so a wrong kind answers 404 to everyone who can see the project."""
    projects = ProjectService(request.user)
    project, perms = projects.get(slug)
    service = ProjectHeaderService(kind)
    service.require_kind(project)
    projects.require(perms.can_manage())
    return service.update(project, payload.data.model_dump(mode="json", exclude_none=True), payload.revision)


@router.get("/{slug}/scheme", response=SchemeOut, auth=None, exclude_none=True)
def get_scheme(request: HttpRequest, slug: str):
    return _read(request, slug, SCHEME)


@router.put("/{slug}/scheme", response=SchemeOut, auth=session, exclude_none=True)
def update_scheme(request: HttpRequest, slug: str, payload: SchemeIn):
    return _write(request, slug, SCHEME, payload)


@router.get("/{slug}/header", response=OntologyHeaderOut, auth=None, exclude_none=True)
def get_ontology_header(request: HttpRequest, slug: str):
    return _read(request, slug, ONTOLOGY)


@router.put("/{slug}/header", response=OntologyHeaderOut, auth=session, exclude_none=True)
def update_ontology_header(request: HttpRequest, slug: str, payload: OntologyHeaderIn):
    return _write(request, slug, ONTOLOGY, payload)
