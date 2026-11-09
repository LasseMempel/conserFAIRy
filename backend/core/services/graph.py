"""The only place that traverses ResourceLink (ADR-0015)."""
from django.db import connection
from django.db.models import FilteredRelation, Q

from core.models import Project, Resource, ResourceLink

MAX_DEPTH = 50

_ANCESTORS_SQL = """
WITH RECURSIVE up(id, depth) AS (
    SELECT target_id, 1 FROM core_resourcelink
    WHERE source_id = %s AND property = %s AND target_id IS NOT NULL
  UNION ALL
    SELECT l.target_id, up.depth + 1 FROM core_resourcelink l JOIN up ON l.source_id = up.id
    WHERE l.property = %s AND l.target_id IS NOT NULL AND up.depth < %s
)
SELECT id FROM up ORDER BY depth
"""

_DESCENDANTS_SQL = """
WITH RECURSIVE down(id, depth) AS (
    SELECT source_id, 1 FROM core_resourcelink WHERE target_id = %s AND property = %s
  UNION ALL
    SELECT l.source_id, down.depth + 1 FROM core_resourcelink l JOIN down ON l.target_id = down.id
    WHERE l.property = %s AND down.depth < %s
)
SELECT DISTINCT id FROM down
"""


class GraphService:
    def __init__(self, property_iri: str):
        self.property = property_iri

    def _ids(self, sql: str, start_id: int, depth: int) -> list[int]:
        with connection.cursor() as cursor:
            cursor.execute(sql, [start_id, self.property, self.property, depth])
            return [row[0] for row in cursor.fetchall()]

    def ancestor_ids(self, resource: Resource, depth: int = MAX_DEPTH) -> list[int]:
        """Nearest first; the depth limit also stops traversal of corrupt (cyclic) data."""
        return self._ids(_ANCESTORS_SQL, resource.pk, depth)

    def ancestors(self, resource: Resource) -> list[Resource]:
        ids = self.ancestor_ids(resource)
        by_id = Resource.objects.in_bulk(ids)
        return [by_id[i] for i in ids if i in by_id]

    def descendant_ids(self, resource: Resource, depth: int | None = None) -> list[int]:
        return self._ids(_DESCENDANTS_SQL, resource.pk, depth or MAX_DEPTH)

    def would_create_cycle(self, child: Resource, new_parent: Resource) -> bool:
        if child.pk is None:
            return False
        return new_parent.pk == child.pk or child.pk in self.ancestor_ids(new_parent)

    def roots(self, project: Project, type_iri: str):
        """Resources of one type without an outgoing link of this property (e.g. top concepts: no broader)."""
        return Resource.objects.filter(project=project, type=type_iri).exclude(links_out__property=self.property)

    def children(self, resource: Resource):
        return Resource.objects.filter(links_out__property=self.property, links_out__target=resource)

    @staticmethod
    def referrers(resource: Resource | None = None, uri: str | None = None):
        """Resources that link to `resource` (or to `uri`), over any property."""
        links = ResourceLink.objects.all()
        links = links.filter(target=resource) if resource is not None else links.filter(target_uri=uri)
        return Resource.objects.filter(pk__in=links.values("source_id")).exclude(pk=getattr(resource, "pk", None))

    def project_tree(self, project: Project, type_iri: str) -> list[dict]:
        """All nodes of one type in a single query: local_id, label map, parent local_id."""
        rows = (
            Resource.objects.filter(project=project, type=type_iri)
            .annotate(parent_link=FilteredRelation("links_out", condition=Q(links_out__property=self.property)))
            .values_list("local_id", "data__prefLabel", "parent_link__target__local_id")
            .order_by("local_id")
        )
        return [{"local_id": lid, "labels": labels or {}, "parent": par} for lid, labels, par in rows]
