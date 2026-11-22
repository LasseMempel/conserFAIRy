"""Names of records (WP-139, ADR-0028 § 6): what lists, titles, linked lists, search hits and delete messages show.

Per class form of a pinned release the name is the first single text field whose path starts at a property with role `name`
(`NamingProperties`, read across the data model's `ReleaseChain`; a qualified first step `P1 → E41` names, `P1 → E42` identifies),
else the first single text field (WP-024 D5). An empty name falls back to the class label, the notation (ADR-0031 § 3) and up to
two key values (first date, first term, linked parent's name), computed on read and never stored (D2). Language maps are shown in English, else in their first
language (Q125).
"""

from dataclasses import dataclass, field
from functools import cached_property

from django.db.models import Q
from django.db.models.fields.json import KeyTextTransform, KeyTransform
from django.db.models.lookups import IContains

from core.models import Resource
from core.services.naming_properties import NamingProperties
from core.services.profile_tree import TreeNode, local_name
from core.services.property_candidates import PropertyCandidates
from core.services.record_forms import FormView, PinnedProfile, first_keys, is_text

NAME_MAX = 200
SEPARATOR = " · "
FALLBACK_PARTS = 2


def pick(label) -> str | None:
    """One text of a language map: English, else the first non-empty one."""
    if not isinstance(label, dict):
        return None
    texts = [label.get("en"), *label.values()]
    return next((str(t) for t in texts if isinstance(t, str) and t.strip()), None)


def value_at(data, keys: list[str]):
    """The value at a record key path; a repeated field gives its first entry, a field with inner steps its `@value`."""
    value = data
    for key in keys:
        value = value.get(key) if isinstance(value, dict) else None
        if isinstance(value, list):
            value = value[0] if value else None
    return value.get("@value") if isinstance(value, dict) and "@value" in value else value


def _is_date(node: TreeNode) -> bool:
    return node.field["value_kind"] == "date"


def _is_term(node: TreeNode) -> bool:
    return node.field["value_kind"] == "concept"


def _is_parent(node: TreeNode) -> bool:
    return node.field["value_kind"] == "entity" and node.field.get("nesting") == "reference"


@dataclass
class ClassNaming:
    label: dict[str, str]
    name: list[str] | None
    parts: list[tuple[str, list[str]]] = field(default_factory=list)  # ("date" | "term" | "parent", keys)


class RecordNames:
    """The names of one pinned profile release (`None`: no pin, every name is empty)."""

    def __init__(self, profile: PinnedProfile | None):
        self.profile = profile
        self._roles: dict[tuple, str | None] = {}
        self.classes = {cls: self._naming(form) for cls, form in profile.forms.items()} if profile else {}

    @cached_property
    def candidates(self) -> PropertyCandidates | None:
        """The data model chain, read once; public releases only, so a name never depends on who reads it."""
        release = self.profile.ontology_release if self.profile else None
        return PropertyCandidates(release) if release else None

    def _role(self, step: dict) -> str | None:
        key = (step["property"], step.get("class"))
        if key not in self._roles:
            uri, cls = key
            if self.candidates is not None:
                self._roles[key] = self.candidates.role(uri, cls)
            else:
                self._roles[key] = NamingProperties.role({uri}, {cls} if cls else set())
        return self._roles[key]

    def _names(self, node: TreeNode) -> bool:
        first = node.field["path"][0]
        return is_text(node) and not first.get("inverse") and self._role(first) == NamingProperties.NAME

    def _class_label(self, class_uri: str) -> dict[str, str]:
        """The class label in the data model, else the class IRI's local name (ADR-0031 § 3)."""
        label = self.profile.class_labels.get(class_uri)
        return label if pick(label) else {"en": local_name(class_uri)}

    def _naming(self, form: FormView) -> ClassNaming:
        tree = form.tree
        parts = [
            (kind, keys)
            for kind, accept in (("date", _is_date), ("term", _is_term), ("parent", _is_parent))
            if (keys := first_keys(tree, accept, repeats=True))
        ]
        return ClassNaming(
            label=self._class_label(form.class_uri),
            name=first_keys(tree, self._names) or first_keys(tree, is_text),
            parts=parts,
        )

    # --- names -------------------------------------------------------------
    def value(self, record: Resource) -> str | None:
        """The value of the name field, or None when it is empty."""
        naming = self.classes.get(record.type)
        found = value_at(record.data, naming.name) if naming and naming.name else None
        return str(found)[:NAME_MAX] if found not in (None, "") and not isinstance(found, dict | list) else None

    def name(self, record: Resource) -> str | None:
        """The name, else class label · notation · up to two key values (D2); None for a record whose class has no class form."""
        own = self.value(record)
        naming = self.classes.get(record.type)
        if own is not None or naming is None:
            return own
        found = []
        for kind, keys in naming.parts:
            text = self._part(record, kind, value_at(record.data, keys))
            if text:
                found.append(text)
            if len(found) == FALLBACK_PARTS:
                break
        return SEPARATOR.join([pick(naming.label), record.local_id, *found])[:NAME_MAX]

    def _part(self, record: Resource, kind: str, value) -> str | None:
        if kind == "date":
            return str(value) if isinstance(value, str) and value else None
        if not isinstance(value, dict):
            return None
        if kind == "term":
            return pick(value.get("label")) or value.get("text")
        if isinstance(value.get("ref"), str):  # a record of this project: its own name value, never its fallback
            parent = Resource.objects.filter(project_id=record.project_id, local_id=value["ref"]).first()
            return self.value(parent) if parent else None
        return pick(value.get("label")) or value.get("identifier")

    def class_label(self, class_uri: str) -> dict[str, str]:
        naming = self.classes.get(class_uri)
        return naming.label if naming else {}

    # --- search ------------------------------------------------------------
    def matching(self, q: str) -> Q:
        """The notation or the name value contains `q` (ORM lookups only, ADR-0018)."""
        found = Q(local_id__icontains=q)
        for cls, naming in self.classes.items():
            if naming.name:
                value = "data"
                for key in naming.name[:-1]:
                    value = KeyTransform(key, value)
                found |= Q(type=cls) & Q(IContains(KeyTextTransform(naming.name[-1], value), q))
        return found

    def classes_of(self, class_uri: str) -> list[str]:
        """The class forms of `class_uri` or one of its subclasses (across the data model chain)."""
        chain = self.candidates
        return [
            cls
            for cls in self.classes
            if cls == class_uri or (chain is not None and class_uri in chain.superclasses(cls))
        ]
