"""The only place that traverses ResourceLink (ADR-0015)."""

from django.db import connection
from django.db.models import Case, Count, F, FilteredRelation, Q, QuerySet, When

from core.models import Project, Resource, ResourceLink
from core.schemas.owl import INVERSE_OF
from core.services.graph_rings import Neighbourhood, Rings

MAX_DEPTH = 50
NEIGHBOURHOOD_CAP = 500

# Rows (resource id or NULL, target URI): external targets (NULL id) end their branch.
_ANCESTORS_SQL = """
WITH RECURSIVE up(id, uri, depth) AS (
    SELECT target_id, target_uri, 1 FROM core_resourcelink WHERE source_id = %s AND property = %s
  UNION ALL
    SELECT l.target_id, l.target_uri, up.depth + 1 FROM core_resourcelink l JOIN up ON l.source_id = up.id
    WHERE l.property = %s AND up.depth < %s
)
SELECT id, uri FROM up ORDER BY depth, id
"""

_DESCENDANTS_SQL = """
WITH RECURSIVE down(id, depth) AS (
    SELECT source_id, 1 FROM core_resourcelink WHERE target_id = %s AND property = %s
  UNION
    SELECT l.source_id, down.depth + 1 FROM core_resourcelink l JOIN down ON l.target_id = down.id
    WHERE l.property = %s AND down.depth < %s
)
SELECT DISTINCT id FROM down
"""


class GraphService:
    def __init__(self, property_iri: str):
        self.property = property_iri

    def _rows(self, sql: str, start_id: int, depth: int) -> list[tuple]:
        with connection.cursor() as cursor:
            cursor.execute(sql, [start_id, self.property, self.property, depth])
            return cursor.fetchall()

    def _ids(self, sql: str, start_id: int, depth: int) -> list[int]:
        return [row[0] for row in self._rows(sql, start_id, depth)]

    def _ancestor_rows(self, resource: Resource, depth: int) -> list[tuple[int | None, str]]:
        """Nearest first, each ancestor once (several parents are allowed, e.g. subClassOf)."""
        rows, seen = [], set()
        for pk, uri in self._rows(_ANCESTORS_SQL, resource.pk, depth):
            key = pk if pk is not None else uri
            if key not in seen:
                seen.add(key)
                rows.append((pk, uri))
        return rows

    def ancestor_ids(self, resource: Resource, depth: int = MAX_DEPTH) -> list[int]:
        """Nearest first; the depth limit also stops traversal of corrupt (cyclic) data."""
        return [pk for pk, _ in self._ancestor_rows(resource, depth) if pk is not None]

    def ancestors(self, resource: Resource, external: bool = False) -> list:
        """Ancestor resources, nearest first; with `external`, targets outside the app are included as URIs
        (e.g. `crm:E54_Dimension` above an imported class)."""
        rows = self._ancestor_rows(resource, MAX_DEPTH)
        by_id = Resource.objects.in_bulk([pk for pk, _ in rows if pk is not None])
        result = []
        for pk, uri in rows:
            if pk is not None and pk in by_id:
                result.append(by_id[pk])
            elif pk is None and external and uri:
                result.append(uri)
        return result

    def descendant_ids(self, resource: Resource, depth: int | None = None) -> list[int]:
        """`UNION` keeps one row per entry and depth, so several parents do not multiply the paths (at most entries × depth)."""
        return self._ids(_DESCENDANTS_SQL, resource.pk, depth or MAX_DEPTH)

    def would_create_cycle(self, child: Resource, new_parent: Resource) -> bool:
        if child.pk is None:
            return False
        return new_parent.pk == child.pk or child.pk in self.ancestor_ids(new_parent)

    def roots(self, project: Project, type_iri: str, parents=None):
        """Resources of one type without an outgoing link of this property (e.g. top concepts: no broader).
        `parents`: a queryset of the resources that count as parents (e.g. the released ones); links to others are ignored."""
        resources = Resource.objects.filter(project=project, type=type_iri)
        if parents is None:
            return resources.exclude(links_out__property=self.property)
        links = ResourceLink.objects.filter(property=self.property, target__in=parents)
        return resources.exclude(pk__in=links.values("source_id"))

    def children(self, resource: Resource):
        return Resource.objects.filter(links_out__property=self.property, links_out__target=resource)

    @staticmethod
    def referrers(resource: Resource | None = None, uri: str | None = None):
        """Resources that link to `resource` (or to `uri`), over any property."""
        links = ResourceLink.objects.all()
        links = links.filter(target=resource) if resource is not None else links.filter(target_uri=uri)
        return Resource.objects.filter(pk__in=links.values("source_id")).exclude(pk=getattr(resource, "pk", None))

    @staticmethod
    def incoming(resource: Resource, uri: str, visible: QuerySet, groups: int = 10, per_group: int = 20) -> list[dict]:
        """Entries of other projects in `visible` linking to `resource` (rows with it as target, or unresolved rows naming its `uri`,
        e.g. term values, D8 of WP-155), per (property, direction): the `groups` largest groups, each with its total and its
        `per_group` newest linking entries (ADR-0028 § 12, WP-140)."""
        links = ResourceLink.objects.filter(
            Q(target=resource) | Q(target__isnull=True, target_uri=uri), source__project__in=visible
        ).exclude(source__project_id=resource.project_id)
        counts = (
            links.values("property", "inverse")
            .annotate(total=Count("source_id", distinct=True))
            .order_by("-total", "property", "inverse")[:groups]
        )
        return [
            {
                **group,
                "sources": list(
                    Resource.objects.filter(
                        pk__in=links.filter(property=group["property"], inverse=group["inverse"]).values("source_id")
                    )
                    .select_related("project")
                    .order_by("-updated_at", "-pk")[:per_group]
                ),
            }
            for group in counts
        ]

    @staticmethod
    def neighbourhood(
        starts: list[Resource], visible: QuerySet, depth: int = 1, cap: int = NEIGHBOURHOOD_CAP
    ) -> Neighbourhood:
        """The entries around `starts` (one entry, or every active entry of a project, WP-234; all of one project, at most `cap`)
        over every `ResourceLink` row in both directions, ring by ring up to `depth` (the walk ends earlier when a ring adds no
        entry to expand), at most `cap` nodes (WP-042). Only active entries of the starts' project are expanded; entries of other
        projects and addresses are outer nodes; incoming rows count only from active entries of `visible` projects, so nothing
        unreadable is named or counted."""
        if not starts:
            return Neighbourhood(nodes={})
        rings = Rings(starts, visible, cap)
        frontier = list(starts)
        for _ in range(depth):
            if not frontier or rings.found.truncated:
                break
            frontier = rings.ring(frontier)
        return rings.found

    @staticmethod
    def linked(resource: Resource, property_iri: str, inverse: bool, type_iri: str | None = None):
        """Active resources of the same project linking to `resource` through `property_iri` (rows of that direction), optionally
        of one type, oldest first: the linked list of a record is the reverse view of its children's back references (WP-155);
        replaced records are not in it (Q129)."""
        links = ResourceLink.objects.filter(target=resource, property=property_iri, inverse=inverse)
        found = Resource.objects.filter(
            pk__in=links.values("source_id"), project_id=resource.project_id, status=Resource.Status.ACTIVE
        )
        if type_iri is not None:
            found = found.filter(type=type_iri)
        return found.exclude(pk=resource.pk).order_by("created_at", "pk")

    @staticmethod
    def targets(resource: Resource):
        """Resources of the same project that `resource` links to, over any property (e.g. the parents of a record)."""
        links = ResourceLink.objects.filter(source=resource, target__isnull=False)
        return Resource.objects.filter(pk__in=links.values("target_id"), project_id=resource.project_id).exclude(
            pk=resource.pk
        )

    @staticmethod
    def inverse_of(resource: Resource) -> dict | None:
        """The reverse side of a property (ADR-0029 § 6, stored once): its own `inverseOf`, else the property of the same project
        whose `inverseOf` points here (ADR-0028 § 13: derived inside one project; the first by local id if several do)."""
        if own := resource.data.get("inverseOf"):
            return own
        source = (
            Resource.objects.filter(
                project_id=resource.project_id, links_out__property=INVERSE_OF, links_out__target=resource
            )
            .exclude(pk=resource.pk)
            .order_by("local_id")
            .values_list("local_id", flat=True)
            .first()
        )
        return {"ref": source} if source is not None else None

    @staticmethod
    def inverse_partners(resource: Resource):
        """The properties of the same project that `resource` names as `inverseOf` or that name it (WP-150)."""
        links = ResourceLink.objects.filter(property=INVERSE_OF)
        ids = links.filter(target=resource).values("source_id").union(links.filter(source=resource).values("target_id"))
        return Resource.objects.filter(pk__in=ids, project_id=resource.project_id).exclude(pk=resource.pk)

    @staticmethod
    def detach_foreign_links(project: Project, resource: Resource | None = None) -> int:
        """Links from other projects to `resource` (or to any resource of `project`) lose their target and keep `target_uri`:
        they become unresolved `{uri}` links, the data of the linking resources is unchanged (WP-072 D9)."""
        links = (
            ResourceLink.objects.filter(target=resource)
            if resource is not None
            else ResourceLink.objects.filter(target__project=project)
        )
        return links.exclude(source__project=project).update(target=None)

    def project_tree(self, project: Project, type_iri: str, label_field: str = "prefLabel") -> list[dict]:
        """All nodes of one type in a single query: local_id, label map, parent local_id (None for roots and for parents
        outside the project), status. A node with several parents in the project (multi-valued `subClassOf`) has one row per parent."""
        rows = (
            Resource.objects.filter(project=project, type=type_iri)
            .annotate(parent_link=FilteredRelation("links_out", condition=Q(links_out__property=self.property)))
            .annotate(
                parent=Case(
                    When(parent_link__target__project=project, then=F("parent_link__target__local_id")), default=None
                )
            )
            .values_list("local_id", f"data__{label_field}", "parent", "status")
            .order_by("local_id", "parent")
            .distinct()
        )
        return [
            {"local_id": lid, "labels": labels or {}, "parent": par, "status": status}
            for lid, labels, par, status in rows
        ]
