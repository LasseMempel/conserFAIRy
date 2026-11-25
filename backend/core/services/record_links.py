"""Link rows and linked lists of records (WP-155, ADR-0028 § 5, 8, ADR-0015).

Every record write rewrites the record's `ResourceLink` rows from its data, walking its class form tree (part-of parts included):
`{ref}` → the record of this project, `{uri}` → `LinkBuilder.resolve_uri` (unresolved: `target_uri` only), a term value `{uri}` →
`target_uri` only (D8); an inverse step `^P` gives a row with `inverse` (D4); the top-level `sameAs`/`seeAlso` entries give
`owl:sameAs`/`rdfs:seeAlso` rows like references (WP-140). A linked list (`list` field) is the reverse view of its
children's back references (D3), read through `GraphService.linked`; its obligation is a conformance issue of the parent (§ 8),
recomputed when a child is written (D7). Callers hold the project lock (ADR-0024 A4); parent rows are locked after it.
"""

from collections.abc import Callable
from dataclasses import dataclass

from core.models import Project, Resource, ResourceLink
from core.services.errors import ErrorItem, Invalid
from core.services.graph import GraphService
from core.services.links import LinkBuilder
from core.services.profile_schema import LINK_KEYS
from core.services.profile_tree import REQUIRING, TreeNode, back_step
from core.services.record_forms import FormView, PinnedProfile
from core.services.record_validation import issue
from core.services.record_values import pointer

LINKED_MAX = 500  # linked records shown per list on one record (the page limit of the API)


@dataclass(frozen=True)
class Edge:
    """One future `ResourceLink` row of a record."""

    property: str
    inverse: bool
    target: Resource | None
    target_uri: str

    def key(self) -> tuple:
        return self.property, self.inverse, getattr(self.target, "pk", None), self.target_uri


class RecordLinks:
    def __init__(self, project: Project, user=None):
        self.project = project
        self.builder = LinkBuilder(project, self._local, user)

    def _local(self, local_id: str) -> Resource | None:
        return Resource.objects.filter(project=self.project, local_id=local_id).first()

    # --- rows --------------------------------------------------------------
    def collect(self, form: FormView, data: dict, strict: bool = True, address: str | None = None) -> list[Edge]:
        """The rows of `data`; a `{ref}` to no record of this project rejects the write (`strict`) or is left out. With the
        record's `address`, a same-as or see-also link to the record itself rejects the write."""
        edges: dict[tuple, Edge] = {}
        errors: list[ErrorItem] = []
        self._walk(form.tree.root, data, [], edges, errors)
        self._same(form, data, address, edges, errors)
        if errors and strict:
            raise Invalid(
                "The record links to records that do not exist.", errors, field="data", code="record.references"
            )
        return list(edges.values())

    def _walk(self, node: TreeNode, value, at: list, edges: dict, errors: list) -> None:
        if not isinstance(value, dict):
            return
        for child in node.ordered():
            item = value.get(child.key)
            entries = list(enumerate(item)) if child.repeat and isinstance(item, list) else [(None, item)]
            for index, entry in entries:
                where = at + [child.key] + ([index] if index is not None else [])
                if child.field and not child.section:
                    own = entry.get("@value") if child.children and isinstance(entry, dict) else entry
                    self._edge(child, own, where, edges, errors)
                if child.children:
                    self._walk(child, entry, where, edges, errors)

    def _same(self, form: FormView, data: dict, address: str | None, edges: dict, errors: list) -> None:
        """The `sameAs`/`seeAlso` lists (keys outside the class form's fields; a field of the same key is walked as a field)."""
        fields = {child.key for child in form.tree.root.ordered()}
        own = self.builder.uris.project_namespace(self.project) + address if address else None
        for key, prop in LINK_KEYS.items():
            values = data.get(key) if key not in fields else None
            for index, value in enumerate(values if isinstance(values, list) else []):
                if address and isinstance(value, dict) and (value.get("ref") == address or value.get("uri") == own):
                    at = pointer([key, index])
                    raise Invalid(
                        "A record cannot be linked as the same as itself.",
                        [ErrorItem(f"{at}: the record itself", "record.same_as_self", {"field": at})],
                        field="data",
                        code="record.same_as_self",
                    )
                self._add(prop, False, "entity", value, [key, index], edges, errors)

    def _edge(self, node: TreeNode, value, where: list, edges: dict, errors: list) -> None:
        kind = node.field["value_kind"]
        if kind in ("entity", "concept"):
            self._add(node.step["property"], bool(node.step.get("inverse")), kind, value, where, edges, errors)

    def _add(self, prop: str, inverse: bool, kind: str, value, where: list, edges: dict, errors: list) -> None:
        if not isinstance(value, dict):
            return
        if kind == "entity" and isinstance(value.get("ref"), str):
            target = self._local(value["ref"])
            if target is None:
                at = pointer(where)
                errors.append(
                    ErrorItem(
                        f"{at}: no record {value['ref']!r} in this project",
                        "record.reference_unknown",
                        {"field": at, "address": value["ref"]},
                    )
                )
                return
            edge = Edge(prop, inverse, target, "")
        elif isinstance(value.get("uri"), str):
            edge = Edge(
                prop, inverse, self.builder.resolve_uri(value["uri"]) if kind == "entity" else None, value["uri"]
            )
        else:
            return  # free text terms and `{identifier}` references have no row
        edges.setdefault(edge.key(), edge)

    @staticmethod
    def _rows(record: Resource, edges: list[Edge]) -> list[ResourceLink]:
        return [
            ResourceLink(
                source=record, property=e.property, inverse=e.inverse, target=e.target, target_uri=e.target_uri
            )
            for e in edges
        ]

    def write(self, record: Resource, edges: list[Edge]) -> None:
        ResourceLink.objects.filter(source=record).delete()
        ResourceLink.objects.bulk_create(self._rows(record, edges))

    def rewrite(self, records: list[Resource], profile: PinnedProfile) -> None:
        """After a re-pin: every record's rows from the class form of its type in `profile` (all records fit it)."""
        rows = [
            row
            for record in records
            for row in self._rows(record, self.collect(profile.form(record.type), record.data, strict=False))
        ]
        ResourceLink.objects.filter(source__in=[record.pk for record in records]).delete()
        ResourceLink.objects.bulk_create(rows, batch_size=5000)

    # --- linked lists ------------------------------------------------------
    @staticmethod
    def _children(record: Resource, f: dict):
        return GraphService.linked(record, *back_step(f), f.get("target_class"))

    def list_issues(self, form: FormView, record: Resource | None = None) -> list[dict]:
        """A `mandatory` (violation) or `recommended` (warning) linked list without a linked record (ADR-0028 § 8)."""
        found = []
        for key, f in form.tree.lists.items():
            if f.get("obligation") not in REQUIRING:
                continue
            if record is None or not self._children(record, f).exists():
                mandatory = f["obligation"] == "mandatory"
                level, code = ("violation", "field.missing") if mandatory else ("warning", "field.recommended")
                found.append(issue(pointer(key.split("/")), level, code))
        return found

    @staticmethod
    def parent_ids(record: Resource) -> set[int]:
        return set(GraphService.targets(record).values_list("pk", flat=True))

    def refresh_parents(self, ids: set[int], profile: PinnedProfile) -> None:
        """D7: the linked-list issues of the records a child links to (before and after its write), in the child's transaction;
        the parents' data and `updated_at` stay, so an open parent form is not stale."""
        parents = Resource.objects.select_for_update().filter(pk__in=ids, project=self.project).order_by("pk")
        for parent in parents:
            form = profile.find(parent.type)
            if form is None or not form.tree.lists:
                continue
            lists = {pointer(key.split("/")) for key in form.tree.lists}
            issues = [i for i in parent.issues if i["path"] not in lists] + self.list_issues(form, parent)
            if issues != parent.issues:
                Resource.objects.filter(pk=parent.pk).update(issues=issues)

    def linked(self, record: Resource, profile: PinnedProfile, label: Callable[[Resource], str | None]) -> dict:
        """Per `list` field key of the record's class form: the linked records of this project (id, type, label), oldest first."""
        form = profile.find(record.type)
        return {
            key: [
                {"id": child.local_id, "type": child.type, "label": label(child)}
                for child in self._children(record, f)[:LINKED_MAX]
            ]
            for key, f in (form.tree.lists.items() if form else [])
        }
