"""Profile field configuration (docs/domain-model.md § Profiles and records, ADR-0010, ADR-0019, Q28, Q33)."""
import json
from typing import Literal

from ninja import Schema
from pydantic import BaseModel, ConfigDict, Field, model_validator

from core.schemas.fields import HttpUri, LangMap, LongLangMap
from core.schemas.owl import OntologyHeader
from core.schemas.projects import Slug
from core.schemas.registry import expand, registry

Obligation = Literal["mandatory", "conditional", "recommended", "optional"]
ValueKind = Literal["text", "number", "date", "uri", "text_or_uri", "concept", "entity"]
Widget = Literal["text", "textarea", "number", "date", "checkbox", "select", "picker", "details"]
MAX_FIELDS = 2000
MAX_STEPS = 30

# Default widget per value kind; `dash:editor` is only written/read when the widget differs (lossless round trip).
DEFAULT_WIDGET = {"text": "text", "number": "number", "date": "date", "uri": "text", "text_or_uri": "text",
                  "concept": "picker", "entity": "details"}


XSD = "http://www.w3.org/2001/XMLSchema#"
DEFAULT_DATATYPE = {"number": XSD + "decimal", "date": XSD + "date"}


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
    options: list[HttpUri] = Field(default_factory=list, max_length=500)
    nesting: Literal["inline", "reference"] | None = None
    target_class: HttpUri | None = None
    order: int = 0
    group: str | None = Field(None, max_length=2000)
    bindings: list[Binding] = Field(default_factory=list, max_length=20)

    @property
    def repeatable(self) -> bool:
        return self.repeat_at is not None

    @model_validator(mode="after")
    def consistent(self):
        if self.datatype is None and self.value_kind in DEFAULT_DATATYPE:  # canonical form: lossless SHACL round trip
            self.datatype = DEFAULT_DATATYPE[self.value_kind]
        if self.repeat_at is not None and self.repeat_at >= len(self.path):
            raise ValueError("repeat_at must point to a step of the path")
        if self.value_kind == "entity" and (self.nesting is None or self.target_class is None):
            raise ValueError("entity fields need nesting and target_class")
        if self.value_kind != "entity" and self.nesting is not None:
            raise ValueError("only entity fields have a nesting")
        if self.bindings and self.value_kind != "concept":
            raise ValueError("only concept fields have bindings")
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
            raise ValueError("group ids must be unique")
        keys = [path_key(f.path) for f in self.fields]
        if len(set(keys)) != len(keys):
            raise ValueError("one field per path: duplicate paths")
        unknown = {f.group for f in self.fields if f.group and f.group not in group_ids}
        if unknown:
            raise ValueError(f"unknown groups: {sorted(unknown)[:5]}")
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
    ontology: ReleaseRef
    root_class: str
    fields: list[dict]
    groups: list[dict]
    derived_from: ReleaseRef | None = None


class ProfileUpdate(Schema):
    fields: list[dict]
    groups: list[dict] = []


class DeriveIn(Schema):
    version: str = Field(max_length=50, description="Release of this profile project to derive from")
    slug: Slug
    title: LangMap | None = None


class PinIn(Schema):
    profile: str = Field(max_length=40, description="Slug of the profile project")
    version: str = Field(max_length=50)
