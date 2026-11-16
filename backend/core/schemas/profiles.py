"""Profile field configuration (docs/domain-model.md § Profiles and records, ADR-0010, ADR-0019, Q28, Q33)."""

import json
import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, TypeAdapter, field_validator, model_validator

from core.schemas.errors import CodedValueError
from core.schemas.fields import HttpUri, LangMap, LongLangMap, SafeText
from core.schemas.owl import OntologyHeader
from core.schemas.registry import expand, registry
from core.services.profile_tree import ProfileTree

Obligation = Literal["mandatory", "conditional", "recommended", "optional"]
ValueKind = Literal["text", "number", "date", "uri", "text_or_uri", "concept", "entity"]
Widget = Literal["text", "textarea", "number", "date", "checkbox", "select", "picker", "details"]
MAX_FIELDS = 2000
MAX_STEPS = 30
MAX_CLASS_FORMS = 200
WORD_MAX = 40
WORD = re.compile(r"[a-z0-9-]*")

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
    nesting: Literal["inline", "list", "reference"] | None = None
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


class VocabularyDefault(BaseModel):
    """Default bindings for the fields of a class form whose value is `term_class` (ADR-0029 § 4)."""

    model_config = ConfigDict(extra="forbid")

    term_class: HttpUri
    bindings: list[Binding] = Field(default_factory=list, max_length=20)


class ClassForm(BaseModel):
    """The fields of one class (ADR-0028 § 3): one SHACL node shape with `sh:targetClass`; paths start at `class`. One field per
    path, groups must exist; `identifier_field` is the record key path (`/`-joined keys, `ProfileTree.field_keys`) of a field."""

    model_config = ConfigDict(extra="forbid", populate_by_name=True)

    class_: HttpUri = Field(alias="class")
    word: str = Field("", max_length=WORD_MAX, description="Naming area of record addresses (D6); may be empty")
    identifier_field: str | None = Field(None, max_length=2000)
    fields: list[ProfileField] = Field(default_factory=list, max_length=MAX_FIELDS)
    groups: list[ProfileGroup] = Field(default_factory=list, max_length=200)
    vocabulary_defaults: list[VocabularyDefault] = Field(default_factory=list, max_length=200)

    @field_validator("word")
    @classmethod
    def uri_safe(cls, value: str) -> str:
        if not WORD.fullmatch(value):
            raise CodedValueError("profile.word_invalid", "a word has only a-z, 0-9 and -")
        return value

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
        terms = [d.term_class for d in self.vocabulary_defaults]
        if len(set(terms)) != len(terms):
            raise CodedValueError("profile.vocabulary_default_twice", "one vocabulary default per term class")
        if self.identifier_field is not None:
            fields = [f.model_dump(mode="json", by_alias=True) for f in self.fields]
            if self.identifier_field not in ProfileTree(fields).field_keys():
                raise CodedValueError(
                    "profile.identifier_field_unknown", "the identifier field is no field of this class form"
                )
        return self


class ProfileContent(BaseModel):
    """class_forms + default_class as stored on `Profile` (ADR-0028 § 3): one class form per class, words unique (D6),
    `default_class` one of the classes."""

    model_config = ConfigDict(extra="forbid")

    class_forms: list[ClassForm] = Field(min_length=1, max_length=MAX_CLASS_FORMS)
    default_class: HttpUri | None = None

    @model_validator(mode="after")
    def consistent(self):
        classes = [form.class_ for form in self.class_forms]
        if len(set(classes)) != len(classes):
            raise CodedValueError("profile.class_twice", "one class form per class")
        words = [form.word for form in self.class_forms if form.word]
        if len(set(words)) != len(words):
            raise CodedValueError("profile.word_twice", "each class form needs its own word")
        if self.default_class not in classes:
            raise CodedValueError("profile.default_class_unknown", "the default class must have a class form")
        self._linked_lists()
        return self

    def _linked_lists(self) -> None:
        """D3, D10: a `list` field needs a class form of its target holding the back reference (the reversed path, as a
        `reference` to the parent class); a `reference` field may target any class."""
        forms = {form.class_: form for form in self.class_forms}
        for form in self.class_forms:
            for f in (f for f in form.fields if f.nesting == "list"):
                child = forms.get(f.target_class)
                params = {"class": f.target_class}
                if child is None:
                    raise CodedValueError(
                        "profile.list_target_missing", "no class form for linked list {class}", params
                    )
                back = [(s.property, not s.inverse) for s in reversed(f.path)]
                if not any(
                    c.nesting == "reference"
                    and c.target_class == form.class_
                    and [(s.property, s.inverse) for s in c.path] == back
                    for c in child.fields
                ):
                    raise CodedValueError(
                        "profile.list_back_reference_missing",
                        "{class} has no back reference for its linked list",
                        params,
                    )

    def dump(self) -> dict:
        """Canonical form: fields of each class form by order, then path (stable across SHACL round trips)."""
        data = self.model_dump(mode="json", by_alias=True, exclude_none=True)
        for form in data["class_forms"]:
            form["fields"].sort(key=lambda f: (f["order"], len(f["path"]), json.dumps(f["path"], sort_keys=True)))
            form.setdefault("identifier_field", None)
        return data


def class_form(content: dict, class_uri: str | None = None) -> dict:
    """The class form of `class_uri` (default: `default_class`) in profile content or a release snapshot (`class_forms`,
    `default_class`)."""
    wanted = class_uri or content.get("default_class")
    return next(form for form in content["class_forms"] if form["class"] == wanted)


def without_code(label: str) -> str:
    """A class label without a leading code such as `E22 ` (plain language, ADR-0023)."""
    return re.sub(r"^[A-Za-z]{1,3}\d+[a-z]?[\s_.]+", "", label.strip())


def word_for(label: str) -> str:
    """Default word of a class form (D6): the class label as a URI-safe word, without a leading code."""
    return re.sub(r"[^a-z0-9]+", "-", without_code(label).lower()).strip("-")[:WORD_MAX].strip("-")


def one_form(cls: str, fields: list, groups: list | None = None, **extra) -> dict:
    """Profile content with a single class form (tests, imports of one node shape)."""
    return {"class_forms": [{"class": cls, "fields": fields, "groups": groups or [], **extra}], "default_class": cls}


class ProfileHeader(OntologyHeader):
    """The `cfy:Profile` header of a SHACL profile file; stored on the Project like the ontology header."""


PROFILE = expand("cfy:Profile")
registry.register("cfy:Profile", ProfileHeader, project_level=True)
