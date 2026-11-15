"""Request/response schemas of the profile API (WP-016, WP-094, WP-099, WP-100, WP-112); content models in core.schemas.profiles."""

from typing import Literal

from ninja import Schema
from pydantic import Field

from core.schemas.fields import HttpUri, LangMap
from core.schemas.profiles import ValueKind
from core.schemas.projects import Slug
from core.schemas.releases import Version


class ReleaseRef(Schema):
    project: str
    version: str


class ProfileOut(Schema):
    revision: int = Field(description="Project revision; send it back with PUT (optimistic lock, WP-022)")
    widgets: dict[str, list[str]] = Field(description="Widgets per value kind that the editor may offer")
    ontology: ReleaseRef
    root_class: str
    fields: list[dict]
    groups: list[dict]
    derived_from: ReleaseRef | None = None


class PropertyCandidateOut(Schema):
    """A property the form section may add as a field (WP-094); `label`/`definition` are content, `uri`/`range` technical."""

    uri: str
    label: LangMap
    definition: dict[str, str]
    kind: Literal["object", "datatype"]
    range: str | None = Field(None, description="First class of the range (the one a new field uses for now)")
    ranges: list[str] = Field(description="All classes of the range (union)")
    range_label: LangMap = Field(description="Label of the range class inside the release (empty if unknown)")
    value_kind: ValueKind | None = Field(
        None, description="Suggested value kind of a datatype property (D2); null: object property"
    )
    datatype: str | None = None
    inherited: bool = Field(description="Fits through a more general class or has no domain")


class ProfileStartIn(Schema):
    """An empty form (WP-112): the data model release it builds on and the class it documents."""

    ontology: str = Field(max_length=40, description="Slug of the ontology project")
    version: Version
    root_class: HttpUri = Field(description="A class of that release")


class ProfileUpdate(Schema):
    revision: int = Field(
        description="The revision the edit is based on; 409 with `current` when the profile changed since"
    )
    fields: list[dict]
    groups: list[dict] = []


class DeriveIn(Schema):
    version: str = Field(max_length=50, description="Release of this profile project to derive from")
    slug: Slug
    title: LangMap | None = None


class PinIn(Schema):
    profile: str = Field(max_length=40, description="Slug of the profile project")
    version: str = Field(max_length=50)
    dry_run: bool = Field(False, description="Only report which records fit (WP-100); nothing changes")


class RecordMisfit(Schema):
    id: str
    label: str | None
    fields: list[LangMap] = Field(description="Fields of the current form version that the new one no longer has")
    errors: list[str] = Field(description="Technical structure errors (shown on demand)")


class NewRequiredField(Schema):
    label: LangMap
    records: int = Field(description="Records that would get a warning for this field")


class FitReportOut(Schema):
    total: int
    fitting: int
    not_fitting: list[RecordMisfit] = Field(description="At most 100")
    not_fitting_total: int
    new_required: list[NewRequiredField]


class PinOut(ReleaseRef):
    report: FitReportOut


class OntologyMoveIn(Schema):
    version: str = Field(max_length=50, description="A newer release of the profile's ontology project")
    revision: int = Field(description="The profile revision the move is based on (409 with `current` when it changed)")
    dry_run: bool = Field(False, description="Only report what the newer release lacks (WP-099); nothing changes")


class UsedElement(Schema):
    uri: str
    label: LangMap
    fields: list[LangMap] = Field(description="Labels of the fields that use the element")
    root: bool = Field(description="The class the form describes")


class UpgradeReportOut(Schema):
    missing: list[UsedElement] = Field(description="Used elements the newer release no longer has (block); at most 100")
    missing_total: int
    deprecated: list[UsedElement] = Field(
        description="Used elements the newer release marks deprecated (warn); at most 100"
    )
    deprecated_total: int


class OntologyMoveOut(Schema):
    report: UpgradeReportOut
    profile: ProfileOut = Field(description="The working copy after the move (unchanged in a dry run)")
