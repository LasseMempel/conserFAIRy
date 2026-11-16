"""The class forms of a pinned profile release as records use them (WP-148, ADR-0028 § 3, 8).

A record of class C is validated, labelled and exported with the class form of C; `PinnedProfile` holds one `FormView` per class
form of the release snapshot.
"""

from dataclasses import dataclass, field
from functools import cached_property

from core.models import Release
from core.schemas.fields import clean_text
from core.services.errors import Conflict, ErrorItem, Invalid
from core.services.profile_tree import ProfileTree, TreeNode
from core.services.record_validation import RecordValidator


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
        return cls(form["class"], form.get("word") or "", form.get("identifier_field"), form["fields"], form["groups"])

    @cached_property
    def tree(self) -> ProfileTree:
        return ProfileTree(self.fields)

    def validator(self, user=None) -> RecordValidator:
        return RecordValidator(self.fields, self.groups, user)

    def label_keys(self) -> list[str] | None:
        return label_keys(self.tree)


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

    def label_keys(self) -> dict[str, list[str] | None]:
        """Label keys per class (D5 of WP-024, per class form)."""
        return {cls: form.label_keys() for cls, form in self.forms.items()}


def label_keys(tree: ProfileTree) -> list[str] | None:
    """Keys to the label value (D5): the first field in profile order that is a single text field outside sections and repeats."""

    def walk(node: TreeNode, keys: list[str]):
        for child in node.ordered():
            if child.repeat or child.section:
                continue
            f = child.field
            if f and f["value_kind"] == "text" and not child.children and f.get("widget") in ("text", "textarea"):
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
