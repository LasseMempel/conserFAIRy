"""Release endpoints under /api/projects/{slug}/releases (WP-013). Logic lives in core.services.releases."""

import json

from django.http import HttpRequest, HttpResponse
from ninja import Path, Router, Status
from ninja.security import SessionAuth

from core.models import Release
from core.schemas.releases import VERSION_PATTERN, ReleaseClassOut, ReleaseIn, ReleaseOut, ReleasePropertyOut
from core.services.identifiers import UriBuilder
from core.services.projects import ProjectService
from core.services.property_candidates import PropertyCandidates
from core.services.releases import ReleaseService
from core.services.users import UserDirectory

session = SessionAuth()
router = Router(tags=["releases"])


def _out(release: Release) -> dict:
    creator = UserDirectory().display_name(release.created_by) if release.created_by else None
    return {
        "version": release.version,
        "created_at": release.created_at,
        "created_by": creator,
        "version_iri": UriBuilder().version_uri(release),
    }


@router.get("/{slug}/releases", response=list[ReleaseOut], auth=None)
def list_releases(request: HttpRequest, slug: str):
    project, _ = ProjectService(request.user).get(slug)
    return [_out(r) for r in ReleaseService.list(project)]


@router.post("/{slug}/releases", response={201: ReleaseOut}, auth=session)
def create_release(request: HttpRequest, slug: str, payload: ReleaseIn):
    projects = ProjectService(request.user)
    project, perms = projects.get(slug)
    projects.require(perms.can_release())
    return Status(201, _out(ReleaseService(request.user).create(project, payload.version)))


@router.get("/{slug}/releases/{version}", response=dict, auth=None)
def get_release(request: HttpRequest, slug: str, version: str = Path(..., pattern=rf"^{VERSION_PATTERN.pattern}$")):
    """The snapshot as a JSON download; sorted keys, so the bytes depend only on the released state."""
    project, _ = ProjectService(request.user).get(slug)
    release = ReleaseService.get(project, version)
    body = json.dumps(release.snapshot, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
    # slug and version are validated patterns, so the file name needs no further encoding.
    disposition = f'attachment; filename="{project.slug}-{release.version}.json"'
    return HttpResponse(body, content_type="application/json", headers={"Content-Disposition": disposition})


@router.get("/{slug}/releases/{version}/classes", response=list[ReleaseClassOut], auth=None)
def release_classes(request: HttpRequest, slug: str, version: str = Path(..., pattern=rf"^{VERSION_PATTERN.pattern}$")):
    """Readers of the project: the classes of one of its releases, by label (WP-112: what a new form can document; WP-159: what a
    class can be based on)."""
    project, _ = ProjectService(request.user).get(slug)
    return PropertyCandidates(ReleaseService.get(project, version)).classes()


@router.get("/{slug}/releases/{version}/properties", response=list[ReleasePropertyOut], auth=None)
def release_properties(
    request: HttpRequest, slug: str, version: str = Path(..., pattern=rf"^{VERSION_PATTERN.pattern}$")
):
    """Readers of the project: the properties of one of its releases, by label (WP-159: what a property can be based on)."""
    project, _ = ProjectService(request.user).get(slug)
    return PropertyCandidates(ReleaseService.get(project, version)).properties()
