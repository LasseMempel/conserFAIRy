"""The fields of a profile as a tree of path steps (WP-017): the one place that turns paths into record keys and nesting.

Used by the schema builder, the record validator and the SHACL writer, so form, validation and export cannot drift.
Record keys (domain model § Resource data format): the local name of the step property, `^` before it for an inverse step, and
`@` + the local name of the class when several sibling steps share the property (qualified steps); a local name that two sibling
properties share (different namespaces) gets `~2`, `~3`, … in field order.
"""

from collections import Counter
from dataclasses import dataclass, field

REQUIRING = ("mandatory", "recommended")  # obligations with sh:minCount 1 (ADR-0010)


def local_name(iri: str) -> str:
    return iri.rstrip("/#").rsplit("#", 1)[-1].rsplit("/", 1)[-1]


def step_id(step: dict) -> tuple:
    return step["property"], bool(step.get("inverse")), step.get("class")


@dataclass(eq=False)
class TreeNode:
    step: dict | None
    key: str = ""
    children: dict[tuple, "TreeNode"] = field(default_factory=dict)
    field: dict | None = None  # the field that ends at this step, if any
    repeat: bool = False
    requirement: str | None = None  # "mandatory" | "recommended": owned by a field with that obligation
    qualified: bool = False  # siblings share the property

    @property
    def section(self) -> bool:
        return bool(self.field and self.field.get("nesting") == "inline")

    def ordered(self) -> list["TreeNode"]:
        return list(self.children.values())


def list_key(f: dict) -> str:
    """The key of a linked list (`list` field) in the `linked` view of its parent (WP-155): its path steps as record keys."""
    return "/".join(("^" if s.get("inverse") else "") + local_name(s["property"]) for s in f["path"])


def back_step(f: dict) -> tuple[str, bool]:
    """(property, inverse) of the last step of a linked list's back reference: the list's first step, reversed (WP-148 D3)."""
    first = f["path"][0]
    return first["property"], not first.get("inverse")


def has_back_reference(f: dict, parent_class: str, child_fields: list[dict]) -> bool:
    """D3, D10 of WP-148: the child class form of a linked list holds its back reference, the list's path reversed with every
    step in the other direction, as a `reference` to the parent class."""
    back = [(s["property"], not s.get("inverse")) for s in reversed(f["path"])]
    return any(
        c.get("nesting") == "reference"
        and c.get("target_class") == parent_class
        and [(s["property"], bool(s.get("inverse"))) for s in c["path"]] == back
        for c in child_fields
    )


class ProfileTree:
    def __init__(self, fields: list[dict]):
        self.root = TreeNode(None)
        self.list_root = TreeNode(None)  # the linked lists as steps, for the SHACL writer and report only (WP-142)
        sections = {tuple(map(step_id, f["path"])) for f in fields if f.get("nesting") == "inline"}
        # a linked list (`list`) is a view of the child's back reference: no key in the parent's data (WP-148 D11)
        self.lists = {list_key(f): f for f in fields if f.get("nesting") == "list"}
        for f in sorted(fields, key=lambda f: (f.get("order", 0), len(f["path"]))):
            self._insert(f, sections, self.list_root if f.get("nesting") == "list" else self.root)
        self._assign_keys(self.root)
        self._assign_keys(self.list_root)

    def _insert(self, f: dict, sections: set, root: TreeNode) -> None:
        path, node = f["path"], root
        ids = tuple(map(step_id, path))
        owned_from = max(
            (i for i in range(1, len(path)) if ids[:i] in sections), default=0
        )  # steps after the enclosing section
        for i, step in enumerate(path):
            node = node.children.setdefault(ids[i], TreeNode(step))
            if f.get("repeat_at") == i:
                node.repeat = True
            if i >= owned_from and f.get("obligation") in REQUIRING and node.requirement != "mandatory":
                node.requirement = f["obligation"]
        node.field = f

    def _assign_keys(self, node: TreeNode) -> None:
        shared = Counter((s.step["property"], bool(s.step.get("inverse"))) for s in node.children.values())
        used: set[str] = set()
        for child in node.children.values():
            step = child.step
            child.qualified = shared[(step["property"], bool(step.get("inverse")))] > 1
            key = ("^" if step.get("inverse") else "") + local_name(step["property"])
            if child.qualified:
                key += "@" + local_name(step.get("class") or "value")
            base, n = key, 1
            while (
                key in used
            ):  # same local name from different namespaces: number it (`name~2`); keys never contain `.` or `/`
                n += 1
                key = f"{base}~{n}"
            used.add(key)
            child.key = key
            self._assign_keys(child)

    def nodes(self, node: TreeNode | None = None):
        """Depth first, in field order."""
        for child in (node or self.root).ordered():
            yield child
            yield from self.nodes(child)

    def field_keys(self, node: TreeNode | None = None, prefix: str = "") -> dict[str, dict]:
        """Record key path (`/`-joined keys) → field, for every field (e.g. the identifier field of a class form)."""
        found = {}
        for child in (node or self.root).ordered():
            path = prefix + child.key
            if child.field:
                found[path] = child.field
            found.update(self.field_keys(child, path + "/"))
        return found
