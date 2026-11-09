"""Profile endpoints under /api/projects/{slug}/profile (WP-016). Logic lives in core.services.profiles."""
from django.http import HttpRequest
from ninja import Router, Status
from ninja.security import SessionAuth

from core.api.projects import project_out
from core.schemas.profiles import DeriveIn, PinIn, ProfileOut, ProfileUpdate, ReleaseRef
from core.schemas.projects import ProjectOut
from core.services.profiles import ProfileService
from core.services.projects import ProjectService

session = SessionAuth()
router = Router(tags=["profiles"])


@router.get("/{slug}/profile", response=ProfileOut, auth=None)
def get_profile(request: HttpRequest, slug: str):
    project, _ = ProjectService(request.user).get(slug)
    return ProfileService.describe(ProfileService.get(project))


@router.put("/{slug}/profile", response=ProfileOut, auth=session)
def update_profile(request: HttpRequest, slug: str, payload: ProfileUpdate):
    """Editors replace fields and groups of the working copy; frozen profiles answer 409."""
    projects = ProjectService(request.user)
    project, perms = projects.get(slug)
    projects.require(perms.can_edit())
    return ProfileService.describe(ProfileService(request.user).update(project, payload.fields, payload.groups))


@router.post("/{slug}/profile/derive", response={201: ProjectOut}, auth=session)
def derive_profile(request: HttpRequest, slug: str, payload: DeriveIn):
    """Any logged-in user who can see the profile derives an editable copy of one of its releases and owns it."""
    source, _ = ProjectService(request.user).get(slug)
    project = ProfileService(request.user).derive(source, payload.version, payload.slug, payload.title)
    return Status(201, project_out(project, "owner"))


@router.put("/{slug}/profile/pin", response=ReleaseRef, auth=session)
def pin_profile(request: HttpRequest, slug: str, payload: PinIn):
    """Owners of a documentation project pin a release of a profile they can see (private profiles of others: 404)."""
    projects = ProjectService(request.user)
    project, perms = projects.get(slug)
    projects.require(perms.can_manage())
    release = ProfileService(request.user).pin(project, payload.profile, payload.version)
    return {"project": payload.profile, "version": release.version}
