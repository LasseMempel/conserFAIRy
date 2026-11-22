"""Request/response schemas for organisations and their members (WP-101, ADR-0026)."""

from typing import Annotated, Literal

from ninja import Schema
from pydantic import AfterValidator, Field

from core.schemas.errors import CodedValueError
from core.schemas.fields import HttpUri, LangMap, Orcid
from core.schemas.projects import Slug
from core.services.identifiers import UriBuilder

OrganisationRole = Literal["admin", "member"]


def _not_platform_uri(value: str) -> str:
    """The organisation's own platform URI is derived from its segment; an identifier names it elsewhere (ADR-0026 C1)."""
    if UriBuilder().is_platform_uri(value):
        raise CodedValueError(
            "organisation.platform_identifier",
            "an identifier must not be a conserFAIRy URI: '{value}'",
            {"value": value},
        )
    return value


Identifier = Annotated[HttpUri, AfterValidator(_not_platform_uri)]


class OrganisationIn(Schema):
    """What `manage.py create_organisation` creates; there is no API for it (C7)."""

    segment: Slug
    name: LangMap = Field(min_length=1)
    identifiers: list[Identifier] = Field(default_factory=list, max_length=20)


class OrganisationOut(Schema):
    segment: str
    name: dict[str, str]
    identifiers: list[str] = Field(description="External identifier IRIs (ROR, Wikidata, …), exported as owl:sameAs")
    uri: str = Field(description="The organisation's platform URI (`BASE_URI + segment + /`)")
    role: OrganisationRole | None = Field(None, description="The caller's role in the organisation; null for others")


class OrganisationProjectOut(Schema):
    slug: str
    kind: str
    title: dict[str, str]


class OrganisationDetailOut(OrganisationOut):
    projects: list[OrganisationProjectOut] = Field(
        default_factory=list, description="Its public projects; membership does not show private ones (ADR-0026 C9)"
    )


class OrganisationMemberIn(Schema):
    orcid: Orcid
    role: OrganisationRole


class OrganisationRoleIn(Schema):
    role: OrganisationRole


class OrganisationMemberOut(Schema):
    orcid: str | None
    display_name: str
    role: OrganisationRole
    source: Literal["manual", "federation"] = Field(description="Where the membership comes from; set by the server")
