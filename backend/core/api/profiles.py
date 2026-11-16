"""Profile endpoints under /api/projects/{slug}/profile (WP-016). Logic lives in core.services.profiles."""

from typing import Literal

from django.http import HttpRequest, HttpResponse, JsonResponse
from ninja import Query, Router, Status
from ninja.security import SessionAuth

from core.api.projects import project_out
from core.schemas.fields import HttpUri
from core.schemas.profile_api import (
    DeriveIn,
    OntologyMoveIn,
    OntologyMoveOut,
    PinIn,
    PinOut,
    ProfileOut,
    ProfileStartIn,
    ProfileUpdate,
    PropertyCandidateOut,
)
from core.schemas.projects import ProjectOut
from core.services.exporters.shacl import ShaclProfileWriter
from core.services.profile_schema import SCHEMA_VERSION, ProfileSchemaBuilder
from core.services.profiles import ProfileService
from core.services.record_forms import effective_fields
from core.services.projects import ProjectService

session = SessionAuth()
router = Router(tags=["profiles"])


@router.get("/{slug}/profile", response=ProfileOut, auth=None)
def get_profile(request: HttpRequest, slug: str):
    project, _ = ProjectService(request.user).get(slug)
    return ProfileService.describe(ProfileService.get(project))


@router.get("/{slug}/profile/properties", response=list[PropertyCandidateOut], auth=None)
def profile_properties(
    request: HttpRequest,
    slug: str,
    class_: HttpUri = Query(..., alias="class"),
    inherited: bool = False,
    reverse: bool = False,
):
    """Readers of the profile: properties of its data model release and the releases it builds on that a section of class `class`
    may add as fields (WP-094, WP-137); `inherited` adds those of more general classes and those without a domain; `reverse` lists
    the properties whose value is the class instead, as inverse steps. Unknown class: empty list."""
    project, _ = ProjectService(request.user).get(slug)
    return ProfileService(request.user).property_candidates(project, class_, inherited, reverse)


def _etag(request: HttpRequest, slug: str, part: str):
    """The profile, readable for the user, and its ETag (the project revision changes with every profile write, ADR-0015)."""
    project, _ = ProjectService(request.user).get(slug)
    profile = ProfileService.get(project)
    etag = f'"{project.slug}-{project.revision}-{part}-v{SCHEMA_VERSION}"'
    return profile, etag, request.headers.get("If-None-Match") == etag


@router.get("/{slug}/profile/schema", response={200: dict, 304: None}, auth=None)
def profile_schema(request: HttpRequest, slug: str, kind: Literal["structure", "conformance", "ui"] = "structure"):
    """JSON Schema 2020-12 (structure: blocks writes; conformance: adds the warnings) or the UI schema of the form (ADR-0017)."""
    profile, etag, fresh = _etag(request, slug, kind)
    if fresh:
        return Status(304, None)
    form = profile.default_form  # one form per class form: WP-148
    schema = getattr(ProfileSchemaBuilder(effective_fields(form), form["groups"]), kind)()
    return JsonResponse(schema, headers={"ETag": etag})


@router.get("/{slug}/profile/shapes.ttl", response={200: None, 304: None}, auth=None)
def profile_shapes(request: HttpRequest, slug: str):
    """The profile as a SHACL file (docs/import-formats.md § SHACL profile); importing it gives the same profile."""
    profile, etag, fresh = _etag(request, slug, "shapes")
    if fresh:
        return Status(304, None)
    return HttpResponse(
        ShaclProfileWriter(profile).write(),
        content_type="text/turtle; charset=utf-8",
        headers={"ETag": etag, "Content-Disposition": f'attachment; filename="{slug}-shapes.ttl"'},
    )


@router.post("/{slug}/profile", response={201: ProfileOut}, auth=session)
def start_profile(request: HttpRequest, slug: str, payload: ProfileStartIn):
    """Editors start the empty form of a profile project that has none (WP-112); the data model release must be readable for
    them and contain the class. A second start answers 409 `profile.exists`."""
    projects = ProjectService(request.user)
    project, perms = projects.get(slug)
    projects.require(perms.can_edit())
    profile = ProfileService(request.user).start(project, payload.ontology, payload.version, payload.default_class)
    return Status(201, ProfileService.describe(profile))


@router.put("/{slug}/profile", response=ProfileOut, auth=session)
def update_profile(request: HttpRequest, slug: str, payload: ProfileUpdate):
    """Editors replace the class forms of the working copy; frozen profiles and stale revisions answer 409 (`current`)."""
    projects = ProjectService(request.user)
    project, perms = projects.get(slug)
    projects.require(perms.can_edit())
    return ProfileService.describe(
        ProfileService(request.user).update(project, payload.class_forms, payload.default_class, payload.revision)
    )


@router.put("/{slug}/profile/ontology", response=OntologyMoveOut, auth=session)
def move_profile_ontology(request: HttpRequest, slug: str, payload: OntologyMoveIn):
    """Editors move the working copy to a newer release of its data model (WP-099); `dry_run` only reports. Missing elements
    answer 409 with the report, a stale revision 409 with `current`."""
    projects = ProjectService(request.user)
    project, perms = projects.get(slug)
    projects.require(perms.can_edit())
    profile, report = ProfileService(request.user).use_ontology_release(
        project, payload.version, payload.revision, payload.dry_run
    )
    return {"report": report.as_dict(), "profile": ProfileService.describe(profile)}


@router.post("/{slug}/profile/derive", response={201: ProjectOut}, auth=session)
def derive_profile(request: HttpRequest, slug: str, payload: DeriveIn):
    """Any logged-in user who can see the profile derives an editable copy of one of its releases and owns it."""
    source, _ = ProjectService(request.user).get(slug)
    project = ProfileService(request.user).derive(source, payload.version, payload.slug, payload.title)
    return Status(201, project_out(project, "owner", member=True))


@router.put("/{slug}/profile/pin", response=PinOut, auth=session)
def pin_profile(request: HttpRequest, slug: str, payload: PinIn):
    """Owners of a documentation project pin a release of a profile they can see (private profiles of others: 404).
    `dry_run` reports which records fit and changes nothing (WP-100); a real pin refuses while any record does not fit (409)."""
    projects = ProjectService(request.user)
    project, perms = projects.get(slug)
    projects.require(perms.can_manage())
    release, report = ProfileService(request.user).pin(project, payload.profile, payload.version, payload.dry_run)
    return {"project": payload.profile, "version": release.version, "report": report.as_dict()}
