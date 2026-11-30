"""The fields of a profile as a tree of path steps (WP-017): the one place that turns paths into record keys and relations.

Used by the schema builder, the record validator and the SHACL writer, so form, validation and export cannot drift.
The relation of an `entity` field follows from the pages (the classes with a class form) and its last step (ADR-0028 § 3,
WP-227 D1): a target without a page is a part (filled inside this record), a target with a page a link stored here (last step
forward) or stored there (last step inverse: read back from the target records, which hold the forward field).
Record keys (domain model § Resource data format): the local name of the step property, `^` before it for an inverse step, and
`@` + the local name of the class when several sibling steps share the property (qualified steps, counted across the data and
the list tree); a local name that two sibling properties share (different namespaces) gets `~2`, `~3`, … in field order.
"""

from collections import Counter
from dataclasses import dataclass, field

REQUIRING = ("mandatory", "recommended")  # obligations with sh:minCount 1 (ADR-0010)
PART, HERE, THERE = "part", "here", "there"  # the relation of an entity field: a part, a link stored here or there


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
    relation: str | None = None  # PART | HERE | THERE for an entity field
    repeat: bool = False
    requirement: str | None = None  # "mandatory" | "recommended": owned by a field with that obligation
    qualified: bool = False  # siblings share the property

    @property
    def section(self) -> bool:
        return self.relation == PART

    def ordered(self) -> list["TreeNode"]:
        return list(self.children.values())


def relation(f: dict, pages) -> str | None:
    """PART, HERE or THERE for an `entity` field (D1 of WP-227), None for other fields; `pages`: the classes with a class form."""
    if f["value_kind"] != "entity":
        return None
    if f.get("target_class") not in pages:
        return PART
    return THERE if f["path"][-1].get("inverse") else HERE


def list_key(f: dict) -> str:
    """The key of a linked list (a link stored there) in the `linked` view of its parent (WP-155): its path steps as record keys."""
    return "/".join(("^" if s.get("inverse") else "") + local_name(s["property"]) for s in f["path"])


def back_step(f: dict) -> tuple[str, bool]:
    """(property, inverse) of the last step of a linked list's back reference: the list's first step, reversed (WP-148 D3)."""
    first = f["path"][0]
    return first["property"], not first.get("inverse")


def has_back_reference(f: dict, parent_class: str, child_fields: list[dict]) -> bool:
    """D3, D10 of WP-148: the class form of the target of a link stored there holds the forward field, the path reversed with
    every step in the other direction, to the parent class (whose page makes it a link stored here)."""
    back = [(s["property"], not s.get("inverse")) for s in reversed(f["path"])]
    return any(
        c["value_kind"] == "entity"
        and c.get("target_class") == parent_class
        and [(s["property"], bool(s.get("inverse"))) for s in c["path"]] == back
        for c in child_fields
    )


class ProfileTree:
    def __init__(self, fields: list[dict], pages):
        """`pages`: the classes with a class form in the profile or snapshot the fields belong to."""
        self.root = TreeNode(None)
        self.list_root = TreeNode(None)  # the linked lists as steps, for the SHACL writer and report only (WP-142)
        relations = {id(f): relation(f, pages) for f in fields}
        sections = {tuple(map(step_id, f["path"])) for f in fields if relations[id(f)] == PART}
        # a link stored there is a view of the target's forward field: no key in this record's data (WP-148 D11)
        self.lists = {list_key(f): f for f in fields if relations[id(f)] == THERE}
        for f in sorted(fields, key=lambda f: (f.get("order", 0), len(f["path"]))):
            node = self._insert(f, sections, self.list_root if relations[id(f)] == THERE else self.root)
            node.relation = relations[id(f)]
        self._assign_keys(self.root, self.list_root)
        self._assign_keys(self.list_root, self.root)

    def _insert(self, f: dict, sections: set, root: TreeNode) -> TreeNode:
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
        return node

    def _assign_keys(self, node: TreeNode, other: TreeNode | None) -> None:
        """Keys per tree; `qualified` counts the siblings of the matching node in the other tree (lists vs data, Q161)."""
        siblings = set(node.children) | set(other.children if other else ())
        shared = Counter((prop, inverse) for prop, inverse, _ in siblings)
        used: set[str] = set()
        for sid, child in node.children.items():
            step = child.step
            child.qualified = shared[sid[:2]] > 1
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
            self._assign_keys(child, other.children.get(sid) if other else None)

    def nodes(self, node: TreeNode | None = None):
        """Depth first, in field order."""
        for child in (node or self.root).ordered():
            yield child
            yield from self.nodes(child)
