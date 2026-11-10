"""Project and membership endpoints (WP-010). Logic lives in core.services.projects."""
from django.http import HttpRequest
from ninja import Router, Status
from ninja.security import SessionAuth

from core.models import Project
from core.schemas.projects import (
    Kind,
    MemberIn,
    MemberOut,
    Orcid,
    ProjectCreate,
    ProjectDetailOut,
    ProjectOut,
    ProjectUpdate,
    RoleIn,
)
from core.services.identifiers import UriBuilder
from core.services.projects import MembershipService, ProjectService

# Unsafe methods require a session and a valid CSRF token; reads are open (permissions decide).
session = SessionAuth()
router = Router(tags=["projects"])


COMPUTED = {"role", "member", "effective_namespace", "effective_uri", "pinned_profile"}


def project_out(project: Project, role: str | None, schema: type[ProjectOut] = ProjectOut, member: bool = False) -> dict:
    data = {field: getattr(project, field) for field in schema.model_fields if field not in COMPUTED}
    uris = UriBuilder()
    return {**data, "role": role, "member": member, "effective_namespace": uris.project_namespace(project),
            "effective_uri": uris.project_uri(project)}


def _member_out(service: MembershipService, slug: str, orcid: str) -> dict:
    return next(m for m in service.list(slug) if m["orcid"] == orcid)


@router.get("", response=list[ProjectOut], auth=None)
def list_projects(request: HttpRequest, kind: Kind | None = None):
    service = ProjectService(request.user)
    perms = [service.permissions(p) for p in service.list(kind)]
    return [project_out(p.project, p.role, member=p.member) for p in perms]


@router.post("", response={201: ProjectOut}, auth=session)
def create_project(request: HttpRequest, payload: ProjectCreate):
    project = ProjectService(request.user).create(payload.model_dump())
    return Status(201, project_out(project, "owner", member=True))


@router.get("/{slug}", response=ProjectDetailOut, auth=None)
def get_project(request: HttpRequest, slug: str):
    project, perms = ProjectService(request.user).get(slug)
    pinned = project.pinned_profile_release
    profile = pinned and {"project": pinned.project.slug, "version": pinned.version, "title": pinned.project.title}
    return {**project_out(project, perms.role, ProjectDetailOut, member=perms.member), "pinned_profile": profile}


@router.patch("/{slug}", response=ProjectOut, auth=session)
def update_project(request: HttpRequest, slug: str, payload: ProjectUpdate):
    service = ProjectService(request.user)
    project = service.update(slug, payload.model_dump(exclude_unset=True, exclude_none=True))
    perms = service.permissions(project)
    return project_out(project, perms.role, member=perms.member)


@router.delete("/{slug}", response={204: None}, auth=session)
def delete_project(request: HttpRequest, slug: str):
    ProjectService(request.user).delete(slug)
    return Status(204, None)


@router.get("/{slug}/members", response=list[MemberOut], auth=None)
def list_members(request: HttpRequest, slug: str):
    return MembershipService(request.user).list(slug)


@router.post("/{slug}/members", response={201: MemberOut}, auth=session)
def add_member(request: HttpRequest, slug: str, payload: MemberIn):
    service = MembershipService(request.user)
    service.add(slug, payload.orcid, payload.role)
    return Status(201, _member_out(service, slug, payload.orcid))


@router.patch("/{slug}/members/{orcid}", response=MemberOut, auth=session)
def change_member_role(request: HttpRequest, slug: str, orcid: Orcid, payload: RoleIn):
    service = MembershipService(request.user)
    service.change_role(slug, orcid, payload.role)
    return _member_out(service, slug, orcid)


@router.delete("/{slug}/members/{orcid}", response={204: None}, auth=session)
def remove_member(request: HttpRequest, slug: str, orcid: Orcid):
    MembershipService(request.user).remove(slug, orcid)
    return Status(204, None)
