"""Request/response schemas for projects and memberships."""
import re
from datetime import datetime
from typing import Annotated, Literal

from pydantic import AfterValidator, Field
from ninja import Schema

from core.schemas.fields import LangMap, LangTag, LongLangMap

SLUG_PATTERN = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")
# Path segments the app or the URI scheme already uses (ADR-0002); never valid as a project slug.
RESERVED_SLUGS = frozenset({
    "accounts", "admin", "api", "assets", "auth", "comments", "id", "new", "p", "projects",
    "settings", "static", "terms", "_allauth",
})
ORCID_PATTERN = r"^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$"

Kind = Literal["vocabulary", "ontology", "profile", "documentation"]
Visibility = Literal["private", "public"]
Role = Literal["owner", "editor", "contributor", "viewer"]


def _check_slug(value: str) -> str:
    if not 3 <= len(value) <= 40 or not SLUG_PATTERN.match(value):
        raise ValueError("slug: 3-40 characters, lowercase letters, digits and single hyphens")
    if value in RESERVED_SLUGS:
        raise ValueError(f"slug {value!r} is reserved")
    return value


Slug = Annotated[str, AfterValidator(_check_slug)]
Orcid = Annotated[str, Field(pattern=ORCID_PATTERN)]


class ProjectCreate(Schema):
    slug: Slug
    kind: Kind
    title: LangMap = Field(min_length=1)
    description: LongLangMap = {}
    visibility: Visibility = "private"
    languages: list[LangTag] = Field(default=["de", "en"], min_length=1, max_length=20)
    license: str = Field(default="", max_length=500)


class ProjectUpdate(Schema):
    slug: Slug | None = None
    title: LangMap | None = None
    description: LongLangMap | None = None
    visibility: Visibility | None = None
    languages: list[LangTag] | None = Field(default=None, min_length=1, max_length=20)
    license: str | None = Field(default=None, max_length=500)


class ProjectOut(Schema):
    slug: str
    kind: str
    origin: str
    title: dict[str, str]
    description: dict[str, str]
    visibility: str
    status: str
    languages: list[str]
    license: str
    role: Role | None = None
    created_at: datetime
    updated_at: datetime


class MemberIn(Schema):
    orcid: Orcid
    role: Role


class RoleIn(Schema):
    role: Role


class MemberOut(Schema):
    orcid: str | None
    display_name: str
    role: Role
