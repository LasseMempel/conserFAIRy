"""Profile field configuration (docs/domain-model.md § Profiles and records, ADR-0010, ADR-0019, Q28, Q33)."""

import json
from typing import Literal

from ninja import Schema
from pydantic import BaseModel, ConfigDict, Field, TypeAdapter, field_validator, model_validator

from core.schemas.errors import CodedValueError
from core.schemas.fields import HttpUri, LangMap, LongLangMap, SafeText
from core.schemas.owl import OntologyHeader
from core.schemas.projects import Slug
from core.schemas.registry import expand, registry
from core.schemas.releases import Version

Obligation = Literal["mandatory", "conditional", "recommended", "optional"]
ValueKind = Literal["text", "number", "date", "uri", "text_or_uri", "concept", "entity"]
Widget = Literal["text", "textarea", "number", "date", "checkbox", "select", "picker", "details"]
MAX_FIELDS = 2000
MAX_STEPS = 30

# Default widget per value kind; `dash:editor` is only written/read when the widget differs (lossless round trip).
DEFAULT_WIDGET = {
    "text": "text",
    "number": "number",
    "date": "date",
    "uri": "text",
    "text_or_uri": "text",
    "concept": "picker",
    "entity": "details",
}
# Widgets that fit a value kind (WP-022 E5; served to the profile editor). `select` needs options, `checkbox` an xsd:boolean field.
WIDGETS_BY_KIND = {
    "text": ["text", "textarea", "select", "checkbox"],
    "number": ["number", "select"],
    "date": ["date", "select"],
    "uri": ["text", "select"],
    "text_or_uri": ["text"],
    "concept": ["picker", "select"],
    "entity": ["details"],
}


def widget_problem(value_kind: str, widget: str, datatype: str | None, has_options: bool) -> str | None:
    """Why `widget` does not fit the field, or None."""
    if widget not in WIDGETS_BY_KIND[value_kind]:
        return f"widget {widget!r} does not fit value kind {value_kind!r}"
    if widget == "select" and not has_options:
        return "a select needs options"
    if widget == "checkbox" and datatype != XSD_BOOLEAN:
        return "yes/no (checkbox) needs datatype xsd:boolean"
    return None


XSD = "http://www.w3.org/2001/XMLSchema#"
XSD_BOOLEAN = XSD + "boolean"
DEFAULT_DATATYPE = {"number": XSD + "decimal", "date": XSD + "date"}
IRI_OPTIONS = ("uri", "concept")  # value kinds whose `sh:in` members are IRIs; other kinds list literals
_HTTP_URI = TypeAdapter(HttpUri)


def field_options(field: dict) -> list[dict]:
    """`{value, label}` per allowed value of a choice field; also reads the plain-IRI options of snapshots made before WP-069."""
    return [{"value": o, "label": {}} if isinstance(o, str) else {"label": {}, **o} for o in field.get("options") or []]


def option_values(field: dict) -> list[str]:
    return [o["value"] for o in field_options(field)]


class ProfileOption(BaseModel):
    """One allowed value of a choice field (`sh:in` member, WP-069): an IRI with labels from the shapes graph, or a literal."""

    model_config = ConfigDict(extra="forbid")

    value: SafeText = Field(min_length=1, max_length=2000)
    label: LangMap = Field(default_factory=dict)


class PathStep(BaseModel):
    """One step of a field path: a property, optionally inverse, optionally qualified by the class of its value."""

    model_config = ConfigDict(extra="forbid", populate_by_name=True)

    property: HttpUri
    inverse: bool = False
    class_: HttpUri | None = Field(None, alias="class")


class Binding(BaseModel):
    """Default vocabulary binding of a concept field (ADR-0008). Without `source`, the source is found by scheme URI at use time (Q33)."""

    model_config = ConfigDict(extra="forbid")

    source: int | None = None
    scheme: HttpUri
    roots: list[HttpUri] = Field(default_factory=list, max_length=50)
    select: Literal["leaf", "any"] = "any"
    allow_manual: bool = True


class ProfileField(BaseModel):
    model_config = ConfigDict(extra="forbid")

    path: list[PathStep] = Field(min_length=1, max_length=MAX_STEPS)
    label: LangMap | None = None
    description: LongLangMap | None = None
    obligation: Obligation = "optional"
    repeat_at: int | None = Field(None, ge=0, description="Index of the repeating step; null = not repeatable")
    value_kind: ValueKind
    datatype: HttpUri | None = Field(None, description="XSD datatype of text/number/date fields")
    widget: Widget
    options: list[ProfileOption] = Field(default_factory=list, max_length=500)
    nesting: Literal["inline", "reference"] | None = None
    target_class: HttpUri | None = None
    order: int = 0
    group: str | None = Field(None, max_length=2000)
    bindings: list[Binding] = Field(default_factory=list, max_length=20)

    @property
    def repeatable(self) -> bool:
        return self.repeat_at is not None

    @field_validator("options", mode="before")
    @classmethod
    def plain_options(cls, value):
        """Profiles stored before WP-069 list options as plain IRIs."""
        return [{"value": o} if isinstance(o, str) else o for o in value or []]

    @model_validator(mode="after")
    def consistent(self):
        if self.datatype is None and self.value_kind in DEFAULT_DATATYPE:  # canonical form: lossless SHACL round trip
            self.datatype = DEFAULT_DATATYPE[self.value_kind]
        if self.repeat_at is not None and self.repeat_at >= len(self.path):
            raise CodedValueError("profile.repeat_at", "repeat_at must point to a step of the path")
        if self.value_kind == "entity" and (self.nesting is None or self.target_class is None):
            raise CodedValueError("profile.entity_nesting", "entity fields need nesting and target_class")
        if self.value_kind != "entity" and self.nesting is not None:
            raise CodedValueError("profile.nesting_not_entity", "only entity fields have a nesting")
        if self.bindings and self.value_kind != "concept":
            raise CodedValueError("profile.bindings_not_concept", "only concept fields have bindings")
        if self.options and self.value_kind in ("entity", "text_or_uri"):
            raise CodedValueError("profile.options_not_allowed", "entity and text-or-URI fields have no options")
        if self.value_kind in IRI_OPTIONS:
            for option in self.options:
                _HTTP_URI.validate_python(option.value)
        problem = widget_problem(self.value_kind, self.widget, self.datatype, bool(self.options))
        if problem:
            raise CodedValueError("profile.widget", problem)
        return self


class ProfileGroup(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(min_length=1, max_length=2000)
    label: LangMap = Field(default_factory=dict)
    order: int = 0


def path_key(path: list[PathStep]) -> tuple:
    return tuple((s.property, s.inverse, s.class_) for s in path)


class ProfileContent(BaseModel):
    """fields + groups as stored on `Profile`; one field per path, groups must exist, sections must precede their parts."""

    model_config = ConfigDict(extra="forbid")

    fields: list[ProfileField] = Field(max_length=MAX_FIELDS)
    groups: list[ProfileGroup] = Field(default_factory=list, max_length=200)

    @model_validator(mode="after")
    def consistent(self):
        group_ids = [g.id for g in self.groups]
        if len(set(group_ids)) != len(group_ids):
            raise CodedValueError("profile.group_ids_twice", "group ids must be unique")
        keys = [path_key(f.path) for f in self.fields]
        if len(set(keys)) != len(keys):
            raise CodedValueError("profile.paths_twice", "one field per path: duplicate paths")
        unknown = {f.group for f in self.fields if f.group and f.group not in group_ids}
        if unknown:
            raise CodedValueError("profile.unknown_groups", "unknown groups: {groups}", {"groups": sorted(unknown)[:5]})
        return self

    def dump(self) -> dict:
        """Canonical form: fields by order, then path (stable across SHACL round trips)."""
        data = self.model_dump(mode="json", by_alias=True, exclude_none=True)
        data["fields"].sort(key=lambda f: (f["order"], len(f["path"]), json.dumps(f["path"], sort_keys=True)))
        return data


class ProfileHeader(OntologyHeader):
    """The `cfy:Profile` header of a SHACL profile file; stored on the Project like the ontology header."""


PROFILE = expand("cfy:Profile")
registry.register("cfy:Profile", ProfileHeader, project_level=True)


# --- API -------------------------------------------------------------------------------------------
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
