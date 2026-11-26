"""Request/response schemas for projects and memberships."""

import re
from datetime import datetime
from typing import Annotated, Literal

from pydantic import AfterValidator, Field
from pydantic.json_schema import SkipJsonSchema
from ninja import Schema

from core.schemas.errors import CodedValueError
from core.schemas.fields import Address, HttpUri, LangMap, LangTag, LongLangMap, Orcid
from core.schemas.owl import OntologyHeader
from core.schemas.releases import Version
from core.schemas.skos import ConceptScheme
from core.services.identifiers import UriBuilder

SLUG_PATTERN = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")
# Path segments the app or the URI scheme already uses (ADR-0002); never valid as a project slug.
RESERVED_SLUGS = frozenset(
    {
        "accounts",
        "admin",
        "api",
        "assets",
        "auth",
        "comments",
        "id",
        "import",
        "new",
        "p",
        "projects",
        "settings",
        "static",
        "terms",
        "_allauth",
    }
)

Kind = Literal["vocabulary", "ontology", "profile", "documentation"]
Visibility = Literal["private", "public"]
Role = Literal["owner", "editor", "contributor", "viewer"]


def _check_slug(value: str) -> str:
    if not 3 <= len(value) <= 40 or not SLUG_PATTERN.fullmatch(value):
        raise CodedValueError(
            "project.slug_invalid", "slug: 3-40 characters, lowercase letters, digits and single hyphens"
        )
    if value in RESERVED_SLUGS:
        raise CodedValueError("project.slug_reserved", "slug '{slug}' is reserved", {"slug": value})
    return value


Slug = Annotated[str, AfterValidator(_check_slug)]


def _not_platform_uri(value: str) -> str:
    """The conserFAIRy namespace is derived from the slug, never stored; storing it would let a project claim another one's URIs."""
    if UriBuilder().is_platform_uri(value):
        raise CodedValueError(
            "project.platform_uri",
            "URIs under the conserFAIRy base URI are derived from the slug; leave the field empty",
        )
    return value


def _check_namespace(value: str) -> str:
    """Ends with `/` or `#`; a namespace of another scheme than http(s) may also end with `:` (`tag:example.org,2026:`, Q182)."""
    ends = ("/", "#") if value.lower().startswith(("http:", "https:")) else ("/", "#", ":")
    if not value.endswith(ends):
        raise CodedValueError(
            "project.namespace_end", "a namespace must end with '/' or '#' (other schemes than http(s) also ':')"
        )
    return value


# Own or original URIs (ADR-0020), of any scheme (Q182). "" clears the stored value (back to the derived conserFAIRy URI).
ProjectUri = Annotated[Address, AfterValidator(_not_platform_uri)]
Namespace = Annotated[ProjectUri, AfterValidator(_check_namespace)]


class ReleaseRef(Schema):
    """A release of another ontology to build on (WP-053, ADR-0025 B3)."""

    project: Slug = Field(description="Slug of the ontology project")
    version: Version


def organisation_field():
    return Field(
        None,
        description=(
            "Segment of an organisation the caller is a member of: the project lives at `BASE_URI/<segment>/<slug>/`, fixed"
        ),
    )


class ProjectCreate(Schema):
    slug: Slug
    kind: Kind
    organisation: Slug | None = organisation_field()
    title: LangMap = Field(min_length=1)
    description: LongLangMap = {}
    visibility: Visibility = "private"
    languages: list[LangTag] = Field(default=["de", "en"], min_length=1, max_length=20)
    license: HttpUri | Literal[""] = ""
    namespace: Namespace | Literal[""] | None = None
    uri: ProjectUri | Literal[""] | None = None
    builds_on: list[ReleaseRef] = Field(
        default_factory=list,
        max_length=20,
        description=(
            "Ontologies only: releases of other ontologies to build on; the project is created with origin `reused`"
        ),
    )


class ProjectUpdate(Schema):
    # Not part of the API (the slug is fixed at creation, ADR-0031 § 2): read only so the service can refuse it (422, Q140 a).
    slug: SkipJsonSchema[str | None] = None
    title: LangMap | None = None
    description: LongLangMap | None = None
    visibility: Visibility | None = None
    languages: list[LangTag] | None = Field(default=None, min_length=1, max_length=20)
    license: HttpUri | Literal[""] | None = None
    namespace: Namespace | Literal[""] | None = Field(None, description="Owner only, until the first release")
    uri: ProjectUri | Literal[""] | None = Field(None, description="Owner only, until the first release")


class ProjectOrganisation(Schema):
    segment: str
    name: dict[str, str]


class ProjectOwner(Schema):
    name: str
    orcid: str | None = Field(description="ORCID iD without URL prefix; null when the person has none")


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
    namespace: str | None = Field(description="Stored own/original namespace; null = conserFAIRy namespace")
    uri: str | None = Field(description="Stored project URI; null = derived")
    effective_namespace: str
    effective_uri: str
    organisation: ProjectOrganisation | None = Field(None, description="The organisation it belongs to; null: personal")
    owners: list[ProjectOwner] = Field(
        default_factory=list,
        description="Owners of a personal project, earliest first, without empty names; [] for an organisation project",
    )
    role: Role | None = None
    member: bool = Field(
        False, description="The caller is a member (own projects); site-admin rights and public access do not count"
    )
    created_at: datetime
    updated_at: datetime


class UriOverlapOut(Schema):
    """Another project the caller can read already uses these URIs (WP-072): a warning, the write went through."""

    code: Literal["uri_overlap"] = "uri_overlap"
    project: str = Field(description="Slug of the other project")
    title: dict[str, str]
    uri: bool = Field(description="Same project URI")
    namespace: bool = Field(description="Same namespace: minted URIs can collide")
    elements: int = Field(description="Number of element URIs both projects hold")


class ProjectWriteOut(ProjectOut):
    warnings: list[UriOverlapOut] = Field(
        default_factory=list, description="Readable projects that already use the namespace or URI"
    )


class PinnedClassForm(Schema):
    """A class form a record can start with (WP-135 D14); `label` is the class label of the data model (plain, no code),
    else the class IRI's local name; a class form is named by its class (ADR-0031 § 3)."""

    uri: str = Field(description="Class IRI; send it as `class` when creating a record")
    label: dict[str, str]


class PinnedRef(Schema):
    project: str
    version: str
    title: dict[str, str]
    class_forms: list[PinnedClassForm] = Field(
        default_factory=list, description="The class forms of the pinned release, default first (WP-135)"
    )


class ImportedRelease(Schema):
    project: str
    version: str
    title: dict[str, str]
    version_iri: str | None = None


class ProjectDetailOut(ProjectOut):
    import_report: dict | None = Field(
        None, description="Report of the file import that created the project; null if created in the app"
    )
    pinned_profile: PinnedRef | None = Field(
        None, description="Documentation projects: the pinned profile release (WP-024)"
    )
    version_iri: str | None = Field(None, description="Version IRI of the latest release (ADR-0025 B2)")
    imports: list[ImportedRelease] = Field(
        default_factory=list, description="Ontologies: the releases it builds on, of projects the caller can read"
    )


class ReusedElementsIn(Schema):
    uris: list[HttpUri] = Field(
        min_length=1, max_length=200, description="Classes or properties of the imported release, by full URI"
    )


class MemberIn(Schema):
    orcid: Orcid
    role: Role


class RoleIn(Schema):
    role: Role


class MemberOut(Schema):
    orcid: str | None
    display_name: str
    role: Role


# --- project headers (WP-040): concept scheme of a vocabulary, owl:Ontology of an ontology --------------------
REVISION_IN = "The project revision the edit is based on; 409 `header.stale` with `current` when it changed since"


class SchemeOut(Schema):
    revision: int = Field(description="Project revision; send it back with PUT (optimistic lock, ADR-0024)")
    data: ConceptScheme


class SchemeIn(Schema):
    revision: int = Field(description=REVISION_IN)
    data: ConceptScheme


class OntologyHeaderOut(Schema):
    revision: int = Field(description="Project revision; send it back with PUT (optimistic lock, ADR-0024)")
    data: OntologyHeader


class OntologyHeaderIn(Schema):
    revision: int = Field(description=REVISION_IN)
    data: OntologyHeader
