"""The ring walk of `GraphService.neighbourhood` (WP-042): one ring of `ResourceLink` rows after the other, nearest first."""

from dataclasses import dataclass, field

from django.db.models import Q, QuerySet

from core.models import Resource, ResourceLink
from core.services.identifiers import UriBuilder


@dataclass
class Neighbourhood:
    """Nodes nearest first by id (local id of the project's own entries, URI of outer ones): the entry, or None for an address
    (the web, or a project the viewer cannot read); lines (source, target, property) → `inverse`, in statement direction."""

    nodes: dict[str, Resource | None]
    lines: dict[tuple[str, str, str], bool] = field(default_factory=dict)
    truncated: bool = False


class Rings:
    """The ring walk of `GraphService.neighbourhood`: per ring one query for the rows, one for new entries, one for readability."""

    def __init__(self, starts: list[Resource], visible: QuerySet, cap: int):
        """`starts`: ring 0, active entries of one project (one entry, or a whole project), at most `cap`."""
        self.project_id, self.visible, self.cap = starts[0].project_id, visible, cap
        self.uris = UriBuilder()
        self.found = Neighbourhood(nodes={start.local_id: start for start in starts})
        self.keys: dict[int, str | None] = {start.pk: start.local_id for start in starts}  # None: left out (deprecated)
        self.entries: dict[str, Resource] = {start.local_id: start for start in starts}  # node id → readable entry
        self.aliases: dict[str, str] = {}  # URI of an own entry → its node id (unresolved rows naming it)

    def key(self, resource: Resource) -> str:
        return resource.local_id if resource.project_id == self.project_id else self.uris.resource_uri(resource)

    def rows(self, frontier: list[Resource]) -> list[tuple]:
        """Outgoing rows of the ring, incoming rows from active entries of readable projects (also unresolved ones naming it)."""
        self.aliases.update({self.uris.resource_uri(r): r.local_id for r in frontier})
        readable = Q(source__project__in=self.visible, source__status=Resource.Status.ACTIVE)
        incoming = Q(target_id__in=[r.pk for r in frontier]) | Q(target__isnull=True, target_uri__in=list(self.aliases))
        return list(
            ResourceLink.objects.filter(Q(source_id__in=[r.pk for r in frontier]) | readable & incoming)
            .order_by("pk")
            .values_list("source_id", "target_id", "target_uri", "property", "inverse")
        )

    def load(self, rows: list[tuple]) -> None:
        """Node ids of new entries; an entry of an unreadable project is its address only, a deprecated readable one is left out."""
        pks = {pk for row in rows for pk in row[:2] if pk is not None} - set(self.keys)
        uri_of = {target: uri for _, target, uri, _, _ in rows if target and uri}
        new = Resource.objects.filter(pk__in=pks).select_related("project__organisation")
        new = {r.pk: r for r in new}
        outer = {r.project_id for r in new.values()} - {self.project_id}
        readable = set(self.visible.filter(pk__in=outer).values_list("pk", flat=True)) | {self.project_id}
        for pk, resource in new.items():
            if resource.project_id not in readable:
                self.keys[pk] = uri_of.get(pk) or self.uris.resource_uri(resource)
            elif resource.status == Resource.Status.ACTIVE:
                self.keys[pk] = self.key(resource)
                self.entries[self.keys[pk]] = resource
            else:
                self.keys[pk] = None

    def ring(self, frontier: list[Resource]) -> list[Resource]:
        """Adds the next ring (cut at the cap, nearest ring first) and its lines; returns its own entries to expand."""
        rows = self.rows(frontier)
        self.load(rows)
        ends = [(self.keys[s], self.keys[t] if t else self.aliases.get(uri, uri), p, i) for s, t, uri, p, i in rows]
        ends = [(s, t, p, i) for s, t, p, i in ends if s is not None and t is not None and s != t]
        nodes = self.found.nodes
        new = {key: self.entries.get(key) for end in ends for key in end[:2] if key not in nodes}
        order = sorted(new, key=lambda k: (new[k] is None or new[k].project_id != self.project_id, k))
        if len(nodes) + len(order) > self.cap:
            order, self.found.truncated = order[: max(self.cap - len(nodes), 0)], True
        nodes.update({key: new[key] for key in order})
        for source, target, prop, inverse in ends:
            if source in nodes and target in nodes:
                line = (target, source, prop) if inverse else (source, target, prop)
                if not inverse or line not in self.found.lines:  # a forward row wins over its inverse partner
                    self.found.lines[line] = inverse
        return [new[k] for k in order if new[k] is not None and new[k].project_id == self.project_id]
