"""Concept scheme endpoints under /api/projects/{slug}/scheme (WP-027). Logic lives in core.services.schemes."""
from django.http import HttpRequest
from ninja import Router
from ninja.security import SessionAuth

from core.schemas.skos import ConceptScheme
from core.services.projects import ProjectService
from core.services.schemes import ConceptSchemeService

session = SessionAuth()
router = Router(tags=["schemes"])


@router.get("/{slug}/scheme", response=ConceptScheme, auth=None, exclude_none=True)
def get_scheme(request: HttpRequest, slug: str):
    project, _ = ProjectService(request.user).get(slug)
    return ConceptSchemeService().get(project)


@router.put("/{slug}/scheme", response=ConceptScheme, auth=session, exclude_none=True)
def update_scheme(request: HttpRequest, slug: str, payload: ConceptScheme):
    projects = ProjectService(request.user)
    project, perms = projects.get(slug)
    ConceptSchemeService.require_vocabulary(project)
    projects.require(perms.can_manage())
    return ConceptSchemeService().update(project, payload.model_dump(mode="json", exclude_none=True))
