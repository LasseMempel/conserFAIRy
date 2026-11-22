"""Organisation and organisation member endpoints (WP-101, ADR-0026). Logic lives in core.services.organisations.
No endpoint creates, renames or verifies an organisation (C7: only `manage.py create_organisation`)."""

from django.http import HttpRequest
from ninja import Router, Status
from ninja.security import SessionAuth

from core.models import Organisation
from core.schemas.fields import Orcid
from core.schemas.organisations import (
    OrganisationDetailOut,
    OrganisationMemberIn,
    OrganisationMemberOut,
    OrganisationOut,
    OrganisationRoleIn,
)
from core.services.identifiers import UriBuilder
from core.services.organisations import OrganisationMembershipService, OrganisationService

# Unsafe methods require a session and a valid CSRF token; member lists need a login too (members only).
session = SessionAuth()
router = Router(tags=["organisations"])


def organisation_out(service: OrganisationService, organisation: Organisation) -> dict:
    return {
        "segment": organisation.segment,
        "name": organisation.name,
        "identifiers": organisation.identifiers,
        "uri": UriBuilder().organisation_uri(organisation.segment),
        "role": service.permissions(organisation).role,
    }


def _member_out(service: OrganisationMembershipService, segment: str, orcid: str) -> dict:
    return next(m for m in service.list(segment) if m["orcid"] == orcid)


@router.get("", response=list[OrganisationOut], auth=None)
def list_organisations(request: HttpRequest):
    service = OrganisationService(request.user)
    return [organisation_out(service, o) for o in service.all()]


@router.get("/{segment}", response=OrganisationDetailOut, auth=None)
def get_organisation(request: HttpRequest, segment: str):
    service = OrganisationService(request.user)
    organisation = service.get(segment)
    projects = [{"slug": p.slug, "kind": p.kind, "title": p.title} for p in service.public_projects(organisation)]
    return {**organisation_out(service, organisation), "projects": projects}


@router.get("/{segment}/members", response=list[OrganisationMemberOut], auth=session)
def list_organisation_members(request: HttpRequest, segment: str):
    return OrganisationMembershipService(request.user).list(segment)


@router.post("/{segment}/members", response={201: OrganisationMemberOut}, auth=session)
def add_organisation_member(request: HttpRequest, segment: str, payload: OrganisationMemberIn):
    service = OrganisationMembershipService(request.user)
    service.add(segment, payload.orcid, payload.role)
    return Status(201, _member_out(service, segment, payload.orcid))


@router.patch("/{segment}/members/{orcid}", response=OrganisationMemberOut, auth=session)
def change_organisation_member_role(request: HttpRequest, segment: str, orcid: Orcid, payload: OrganisationRoleIn):
    service = OrganisationMembershipService(request.user)
    service.change_role(segment, orcid, payload.role)
    return _member_out(service, segment, orcid)


@router.delete("/{segment}/members/{orcid}", response={204: None}, auth=session)
def remove_organisation_member(request: HttpRequest, segment: str, orcid: Orcid):
    OrganisationMembershipService(request.user).remove(segment, orcid)
    return Status(204, None)
