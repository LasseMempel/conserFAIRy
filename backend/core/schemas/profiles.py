"""Profile field configuration (docs/domain-model.md § Profiles and records, ADR-0010, ADR-0019, Q28, Q33)."""

import json
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, TypeAdapter, field_validator, model_validator

from core.schemas.errors import CodedValueError
from core.schemas.fields import HttpUri, LangMap, LongLangMap, SafeText
from core.schemas.owl import OntologyHeader
from core.schemas.registry import expand, registry
from core.services.profile_tree import HERE, THERE, has_back_reference, relation, step_id
from core.services.record_values import XSD, XSD_BOOLEAN, number_option

Obligation = Literal["mandatory", "conditional", "recommended", "optional"]
ValueKind = Literal["text", "number", "date", "uri", "text_or_uri", "concept", "entity"]
Widget = Literal["text", "textarea", "number", "date", "checkbox", "select", "picker", "details"]
MAX_FIELDS = 2000
MAX_STEPS = 30
MAX_CLASS_FORMS = 200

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


DEFAULT_DATATYPE = {"number": XSD + "decimal", "date": XSD + "date"}
IRI_OPTIONS = ("uri", "concept")  # value kinds whose `sh:in` members are IRIs; other kinds list literals
LITERAL_KINDS = ("text", "number", "date")  # value kinds written as RDF literals
_HTTP_URI = TypeAdapter(HttpUri)


def field_options(field: dict) -> list[dict]:
    """`{value, label}` per allowed value of a choice field; also reads the plain-IRI options of snapshots made before WP-069."""
    return [{"value": o, "label": {}} if isinstance(o, str) else {"label": {}, **o} for o in field.get("options") or []]


def option_values(field: dict) -> list[str]:
    return [o["value"] for o in field_options(field)]


def inverse_literal(last_step: dict, value_kind: str) -> bool:
    """A literal at the end of an inverse step would be the subject of a triple: not RDF (AUDIT-4)."""
    return bool(last_step.get("inverse")) and value_kind in LITERAL_KINDS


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
    target_class: HttpUri | None = None
    order: int = 0
    group: str | None = Field(None, max_length=2000)
    bindings: list[Binding] = Field(default_factory=list, max_length=20)

    @property
    def repeatable(self) -> bool:
        return self.repeat_at is not None

    def _number_options(self) -> None:
        """Number options in their canonical form (`"1.0"` → `"1"`), as records are written; never rounded (WP-076 D3)."""
        for option in self.options:
            canonical = number_option(option.value, self.datatype)
            if canonical is None:
                raise CodedValueError(
                    "profile.option_invalid",
                    "{value} is not a number of this field's type",
                    {"value": option.value[:30]},
                )
            option.value = canonical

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
        if self.value_kind == "entity" and self.target_class is None:
            raise CodedValueError("profile.entity_target", "entity fields need a target_class")
        if self.bindings and self.value_kind != "concept":
            raise CodedValueError("profile.bindings_not_concept", "only concept fields have bindings")
        if self.options and self.value_kind in ("entity", "text_or_uri"):
            raise CodedValueError("profile.options_not_allowed", "entity and text-or-URI fields have no options")
        if inverse_literal(self.path[-1].model_dump(), self.value_kind):
            raise CodedValueError(
                "profile.inverse_literal", "a text, number or date field cannot end in an inverse step"
            )
        if self.value_kind in IRI_OPTIONS:
            for option in self.options:
                _HTTP_URI.validate_python(option.value)
        if self.value_kind == "number":
            self._number_options()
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
    path, groups must exist."""

    model_config = ConfigDict(extra="forbid", populate_by_name=True)

    class_: HttpUri = Field(alias="class")
    fields: list[ProfileField] = Field(default_factory=list, max_length=MAX_FIELDS)
    groups: list[ProfileGroup] = Field(default_factory=list, max_length=200)
    vocabulary_defaults: list[VocabularyDefault] = Field(default_factory=list, max_length=200)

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
        return self


class ProfileContent(BaseModel):
    """class_forms as stored on `Profile` (ADR-0028 § 3): one class form per class (named by it, ADR-0031 § 3), in page order
    (the order they were added, WP-172 D2); no page comes first."""

    model_config = ConfigDict(extra="forbid")

    class_forms: list[ClassForm] = Field(min_length=1, max_length=MAX_CLASS_FORMS)

    @model_validator(mode="after")
    def consistent(self):
        classes = [form.class_ for form in self.class_forms]
        if len(set(classes)) != len(classes):
            raise CodedValueError("profile.class_twice", "one class form per class")
        for form in self.class_forms:
            self._relations(form, set(classes))
        return self

    def _relations(self, form: ClassForm, pages: set) -> None:
        """D1 of WP-227: a step to a page ends the path (its fields belong to that page); an inverse step to a page only as the
        last step of a path without parts before it, and its target page holds the forward field (the back reference)."""
        fields = [f.model_dump(mode="json", by_alias=True) for f in form.fields]
        links = {tuple(map(step_id, f["path"])) for f in fields if relation(f, pages) in (HERE, THERE)}
        for f in fields:
            path, params = f["path"], {"class": form.class_}
            ids = tuple(map(step_id, path))
            if any(s.get("class") in pages for s in path[:-1]) or any(ids[:i] in links for i in range(1, len(path))):
                raise CodedValueError("profile.path_through_page", "a field path continues behind a page", params)
            if relation(f, pages) != THERE:
                continue
            if len(path) > 1:
                raise CodedValueError(
                    "profile.inverse_link_in_part", "a link stored in the other record must start at the page", params
                )
            target = next(t for t in self.class_forms if t.class_ == f["target_class"])
            children = [c.model_dump(mode="json", by_alias=True) for c in target.fields]
            if not has_back_reference(f, form.class_, children):
                raise CodedValueError(
                    "profile.list_back_reference_missing",
                    "{class} has no field that links back for this relation",
                    {"class": f["target_class"]},
                )

    def dump(self) -> dict:
        """Canonical form: fields of each class form by order, then path (stable across SHACL round trips)."""
        data = self.model_dump(mode="json", by_alias=True, exclude_none=True)
        for form in data["class_forms"]:
            form["fields"].sort(key=lambda f: (f["order"], len(f["path"]), json.dumps(f["path"], sort_keys=True)))
        return data


def class_form(content: dict, class_uri: str) -> dict:
    """The class form of `class_uri` in profile content or a release snapshot (`class_forms`)."""
    return next(form for form in content["class_forms"] if form["class"] == class_uri)


def one_form(cls: str, fields: list, groups: list | None = None, **extra) -> dict:
    """Profile content with a single class form (tests, imports of one node shape)."""
    return {"class_forms": [{"class": cls, "fields": fields, "groups": groups or [], **extra}]}


class ProfileHeader(OntologyHeader):
    """The `cfy:Profile` header of a SHACL profile file; stored on the Project like the ontology header."""


PROFILE = expand("cfy:Profile")
registry.register("cfy:Profile", ProfileHeader, project_level=True)
