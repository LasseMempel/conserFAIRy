"""The class forms of a pinned profile release as records use them (WP-148, ADR-0028 § 3, 8).

A record of class C is validated, labelled and exported with the class form of C; `PinnedProfile` holds one `FormView` per class
form of the release snapshot.
"""

from collections.abc import Callable
from dataclasses import dataclass, field
from functools import cached_property

from core.models import Release
from core.schemas.fields import clean_text, without_code
from core.services.errors import Conflict, ErrorItem, Invalid
from core.services.profile_tree import ProfileTree, TreeNode
from core.services.record_validation import RecordValidator
from core.services.releases import ReleaseService


@dataclass
class FormView:
    """One class form of a release snapshot."""

    class_uri: str
    word: str
    identifier_field: str | None
    fields: list[dict]
    groups: list[dict] = field(default_factory=list)

    @classmethod
    def of(cls, form: dict) -> "FormView":
        return cls(form["class"], form["word"], form.get("identifier_field"), effective_fields(form), form["groups"])

    @cached_property
    def tree(self) -> ProfileTree:
        return ProfileTree(self.fields)

    def validator(self, user=None) -> RecordValidator:
        return RecordValidator(self.fields, self.groups, user)


@dataclass
class PinnedProfile:
    """The profile content of a release (snapshot), as records are validated and rendered against it."""

    release: Release
    forms: dict[str, FormView]
    default_class: str

    @classmethod
    def of(cls, release: Release) -> "PinnedProfile":
        content = release.snapshot.get("profile")
        if content is None:
            raise Conflict("This release has no profile.", code="release.no_profile")
        forms = {form["class"]: FormView.of(form) for form in content["class_forms"]}
        return cls(release, forms, content.get("default_class") or next(iter(forms)))

    def find(self, class_iri: str | None) -> FormView | None:
        return self.forms.get(class_iri or self.default_class)

    def form(self, class_iri: str | None = None) -> FormView:
        """The class form of `class_iri` (default: the default class); 422 if the form has none."""
        found = self.find(class_iri)
        if found is None:
            raise Invalid(
                "The form has no class form for this class.",
                field="class",
                code="record.class_unknown",
                params={"class": class_iri},
            )
        return found

    def choices(self) -> list[dict]:
        """The class forms a record can start with (WP-135 D14), default first; `label` is the class label in the data model
        release the profile builds on, without a code (ADR-0023), else the word."""
        labels = self.class_labels
        ordered = sorted(self.forms.values(), key=lambda form: form.class_uri != self.default_class)
        return [
            {"uri": form.class_uri, "word": form.word, "label": labels.get(form.class_uri) or {"en": form.word}}
            for form in ordered
        ]

    @cached_property
    def ontology_release(self) -> Release | None:
        """The data model release the profile builds on (None if it no longer exists)."""
        ref = self.release.snapshot["profile"].get("ontology") or {}
        return Release.objects.filter(project__slug=ref.get("project"), version=ref.get("version")).first()

    @cached_property
    def class_labels(self) -> dict[str, dict[str, str]]:
        """Per class form: the class label in the data model release, without a code (ADR-0023); empty if unknown."""
        if self.ontology_release is None:
            return {}
        rows = ReleaseService.resources_by_uri(self.ontology_release)
        return {
            uri: {
                lang: without_code(text)
                for lang, text in ((rows.get(uri) or {}).get("data") or {}).get("label", {}).items()
            }
            for uri in self.forms
        }


def effective_fields(form: dict) -> list[dict]:
    """The fields of a class form as the record form and the binding check use them (ADR-0029 § 4): a term field without own
    bindings takes the class form's `vocabulary_defaults` entry for its term class (`target_class`); own bindings win."""
    defaults = {d["term_class"]: d.get("bindings") or [] for d in form.get("vocabulary_defaults") or []}
    return [
        {**f, "bindings": defaults[f["target_class"]]}
        if f["value_kind"] == "concept" and not f.get("bindings") and defaults.get(f.get("target_class"))
        else f
        for f in form["fields"]
    ]


def is_text(node: TreeNode) -> bool:
    """A plain text field (no inner steps, a text or textarea widget): what can name a record (D5 of WP-024)."""
    f = node.field
    return bool(f and f["value_kind"] == "text" and not node.children and f.get("widget") in ("text", "textarea"))


def first_keys(tree: ProfileTree, accept: Callable[[TreeNode], bool], repeats: bool = False) -> list[str] | None:
    """Keys to the first field in profile order that `accept`s, outside sections (and repeats unless `repeats`)."""

    def walk(node: TreeNode, keys: list[str]):
        for child in node.ordered():
            if child.section or (child.repeat and not repeats):
                continue
            if child.field and accept(child):
                return keys + [child.key]
            found = walk(child, keys + [child.key])
            if found:
                return found
        return None

    return walk(tree.root, [])


def check_text(value, at: str = "") -> None:
    """ADR-0018: every string in a record is normalized text without control characters (lengths: the structure schema)."""
    if isinstance(value, str):
        try:
            clean_text(value)
        except ValueError as exc:
            item = ErrorItem(
                f"{at or '/'}: {exc}",
                getattr(exc, "type", None),
                {"field": at or "/", **(getattr(exc, "context", None) or {})},
            )
            raise Invalid("Invalid record data.", [item], code="record.invalid") from None
    elif isinstance(value, dict):
        for key, item in value.items():
            check_text(key, at)
            check_text(item, f"{at}/{key}")
    elif isinstance(value, list):
        for index, item in enumerate(value):
            check_text(item, f"{at}/{index}")
