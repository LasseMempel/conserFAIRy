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
    ProjectWriteOut,
    RoleIn,
)
from core.services.identifiers import UriBuilder
from core.services.projects import MembershipService, ProjectService
from core.services.record_forms import PinnedProfile
from core.services.releases import ReleaseService
from core.services.uri_overlaps import UriOverlapService

# Unsafe methods require a session and a valid CSRF token; reads are open (permissions decide).
session = SessionAuth()
router = Router(tags=["projects"])


COMPUTED = {
    "role",
    "member",
    "effective_namespace",
    "effective_uri",
    "pinned_profile",
    "warnings",
    "version_iri",
    "imports",
    "organisation",
    "owners",
}


def project_out(
    project: Project, role: str | None, schema: type[ProjectOut] = ProjectOut, member: bool = False
) -> dict:
    data = {field: getattr(project, field) for field in schema.model_fields if field not in COMPUTED}
    uris = UriBuilder()
    return {
        **data,
        "role": role,
        "member": member,
        "effective_namespace": uris.project_namespace(project),
        "effective_uri": uris.project_uri(project),
        "organisation": project.organisation
        and {"segment": project.organisation.segment, "name": project.organisation.name},
        "owners": ProjectService.owners(project),
    }


def _member_out(service: MembershipService, slug: str, orcid: str) -> dict:
    return next(m for m in service.list(slug) if m["orcid"] == orcid)


@router.get("", response=list[ProjectOut], auth=None)
def list_projects(request: HttpRequest, kind: Kind | None = None):
    service = ProjectService(request.user)
    perms = [service.permissions(p) for p in service.list(kind)]
    return [project_out(p.project, p.role, member=p.member) for p in perms]


@router.post("", response={201: ProjectWriteOut}, auth=session)
def create_project(request: HttpRequest, payload: ProjectCreate):
    project = ProjectService(request.user).create(payload.model_dump())
    warnings = UriOverlapService(request.user).for_project(project)
    return Status(201, {**project_out(project, "owner", ProjectWriteOut, member=True), "warnings": warnings})


@router.get("/{slug}", response=ProjectDetailOut, auth=None)
def get_project(request: HttpRequest, slug: str):
    project, perms = ProjectService(request.user).get(slug)
    pinned = project.pinned_profile_release
    profile = pinned and {
        "project": pinned.project.slug,
        "version": pinned.version,
        "title": pinned.project.title,
        "class_forms": PinnedProfile.of(pinned).choices(),
    }
    uris, releases = UriBuilder(), ReleaseService(request.user)
    latest = releases.latest(project)
    imports = [
        {"project": r.project.slug, "version": r.version, "title": r.project.title, "version_iri": uris.version_uri(r)}
        for r in releases.imported(project)
    ]
    return {
        **project_out(project, perms.role, ProjectDetailOut, member=perms.member),
        "pinned_profile": profile,
        "version_iri": latest and uris.version_uri(latest),
        "imports": imports,
    }


@router.patch("/{slug}", response=ProjectWriteOut, auth=session)
def update_project(request: HttpRequest, slug: str, payload: ProjectUpdate):
    service = ProjectService(request.user)
    changes = payload.model_dump(exclude_unset=True, exclude_none=True)
    project = service.update(slug, changes)
    perms = service.permissions(project)
    warnings = UriOverlapService(request.user).for_project(project) if {"namespace", "uri"} & changes.keys() else []
    return {**project_out(project, perms.role, ProjectWriteOut, member=perms.member), "warnings": warnings}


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
