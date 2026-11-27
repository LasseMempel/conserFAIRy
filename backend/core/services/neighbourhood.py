"""The neighbourhood of one entry (WP-042), or of a whole project (WP-234): one rule for records, terms, classes and properties.
Nodes are entries, lines every stored link (`ResourceLink`) in both directions (`GraphService.neighbourhood`); entries of other
projects and web addresses are outer nodes. Authorization of the project is done by the caller (core/api); everything outside it
comes from `visible_projects`.
"""

from functools import reduce
from operator import or_

from django.db.models import Count, Q

from core.models import Project, Resource
from core.permissions import ProjectPermissions
from core.services.entry_connections import EntryNames, PropertyNames
from core.services.errors import NotFound
from core.services.graph import MAX_DEPTH, NEIGHBOURHOOD_CAP, GraphService
from core.services.graph_rings import Neighbourhood
from core.services.identifiers import UriBuilder


class NeighbourhoodService:
    def __init__(self, user=None):
        self.visible = ProjectPermissions.visible_projects(user)
        self.entries = EntryNames()
        self.properties = PropertyNames(self.visible)
        self.uris = UriBuilder()

    @staticmethod
    def start(project: Project, local_id: str) -> Resource:
        """An active entry of the project; unknown and deprecated ones are not found."""
        found = (
            Resource.objects.filter(project=project, local_id=local_id, status=Resource.Status.ACTIVE)
            .select_related("project__organisation")
            .first()
        )
        if found is None:
            raise NotFound("Resource not found.", code="resource.not_found")
        return found

    def of(self, project: Project, local_id: str | None = None, depth: int = 1) -> dict:
        """Around the entry `local_id`, `depth` rings; without one the whole project (WP-234 D2): every active entry and what it
        links to, or, when that is more than the cap, "too large" with its most connected entry as the start (D5, D6)."""
        if local_id is None:
            return self.whole(project)
        start = self.start(project, local_id)
        return self._answer(
            project, start.local_id, GraphService.neighbourhood([start], self.visible, min(depth, MAX_DEPTH))
        )

    def whole(self, project: Project) -> dict:
        """Never a cut picture of a whole project: there is no middle to keep, a cut would drop arbitrary entries (D5)."""
        entries = list(
            Resource.objects.filter(project=project, status=Resource.Status.ACTIVE)
            .select_related("project__organisation")
            .order_by("local_id")[: NEIGHBOURHOOD_CAP + 1]
        )
        if len(entries) <= NEIGHBOURHOOD_CAP:
            found = GraphService.neighbourhood(entries, self.visible, MAX_DEPTH, NEIGHBOURHOOD_CAP)
            if not found.truncated:
                return self._answer(project, None, found)
        start = self.most_connected(project)
        return self._answer(project, start.local_id, Neighbourhood(nodes={start.local_id: start}), too_large=True)

    def most_connected(self, project: Project) -> Resource:
        """The active entry with the most stored links in both directions (D6), incoming ones only from active entries of
        readable projects (nothing unreadable is counted); ties: the last changed. One query."""
        incoming = Q(links_in__source__project__in=self.visible, links_in__source__status=Resource.Status.ACTIVE)
        return (
            Resource.objects.filter(project=project, status=Resource.Status.ACTIVE)
            .annotate(links=Count("links_out", distinct=True) + Count("links_in", filter=incoming, distinct=True))
            .select_related("project__organisation")
            .order_by("-links", "-updated_at", "pk")
            .first()
        )

    def _answer(self, project: Project, start: str | None, found: Neighbourhood, too_large: bool = False) -> dict:
        labels = self.properties.labels({prop for _, _, prop in found.lines})
        named = self.entries_at([key for key, entry in found.nodes.items() if entry is None], project)
        self._key_own_by_local_id(found, named, project)
        return {
            "start": start,
            "nodes": [self._node(key, entry, project) for key, entry in found.nodes.items()],
            "lines": [
                {
                    "source": source,
                    "target": target,
                    "property": prop,
                    "inverse": inverse,
                    "name": self.properties.registry_names.get(prop),
                    "label": labels.get(prop),
                }
                for (source, target, prop), inverse in found.lines.items()
            ],
            "truncated": found.truncated or too_large,
            "too_large": too_large,
        }

    def entries_at(self, uris: list[str], project: Project) -> dict[str, Resource]:
        """Readable active entries that unresolved addresses name (term values are stored as `{uri}`, WP-155 D8), in one query:
        kept URIs by local id, conserFAIRy URIs in their defining project. An address several readable projects hold (copies
        of one file) names the own project's entry, else stays an address."""
        if not uris:
            return {}
        parsed = {uri: self.uris.parse(uri) for uri in uris}
        platform = [found for found in parsed.values() if found is not None]
        match = Q(local_id__in=[uri for uri, found in parsed.items() if found is None])
        if platform:
            defining = Project.objects.filter(
                reduce(or_, [p.projects() for p in platform]), namespace__isnull=True, uri__isnull=True
            )
            match |= Q(project__in=defining, local_id__in=[p.local_id for p in platform])
        candidates = Resource.objects.filter(
            match, project__in=self.visible, status=Resource.Status.ACTIVE
        ).select_related("project__organisation")
        by_uri: dict[str, list[Resource]] = {}
        for entry in candidates:
            by_uri.setdefault(self.uris.resource_uri(entry), []).append(entry)
        wanted, named = set(uris), {}
        for uri, entries in by_uri.items():
            own = [entry for entry in entries if entry.project_id == project.pk]
            if uri in wanted and len(own or entries) == 1:
                named[uri] = (own or entries)[0]
        return named

    @staticmethod
    def _key_own_by_local_id(found: Neighbourhood, named: dict[str, Resource], project: Project) -> None:
        """Names the addresses `entries_at` found; one naming an own entry (a term value is never resolved, WP-155 D8) becomes
        that entry's node by its local id, merged with it when present; a forward line wins over its inverse partner."""
        keys = {uri: entry.local_id for uri, entry in named.items() if entry.project_id == project.pk}
        found.nodes = {keys.get(key, key): named.get(key, entry) for key, entry in found.nodes.items()}
        lines: dict[tuple[str, str, str], bool] = {}
        for (source, target, prop), inverse in found.lines.items():
            line = (keys.get(source, source), keys.get(target, target), prop)
            if line[0] != line[1]:
                lines[line] = lines.get(line, True) and inverse
        found.lines = lines

    def _node(self, key: str, entry: Resource | None, project: Project) -> dict:
        if entry is None:
            return {"id": key, "name": None, "kind": "address", "outside": True, "slug": None, "local_id": None}
        outside = entry.project_id != project.pk
        return {
            "id": key,
            "name": self.entries.name(entry),
            "kind": self.entries.kind(entry),
            "outside": outside,
            "slug": entry.project.slug if outside else None,
            "local_id": entry.local_id if outside else None,
        }
