"""Readable projects that already use the same URIs (WP-072 D1–D4): a warning, never a refusal. Holding a URI says nothing about
authorship. Only projects the user can read are checked (D2): anything else would reveal that a private project holds a URI."""

from django.conf import settings
from django.db.models import Count, Q

from core.models import Project, Resource
from core.permissions import ProjectPermissions
from core.services.identifiers import is_absolute_uri


class UriOverlapService:
    def __init__(self, user=None):
        self.user = user

    def overlaps(
        self, uri: str | None = None, namespace: str | None = None, element_uris=(), exclude: Project | None = None
    ) -> list[dict]:
        """One entry per readable project: `{project, title, uri, namespace, elements}` (slug, title map, two flags and the number
        of shared element URIs), ordered by slug. One query per kind, so a large import costs three queries, not one per element."""
        readable = ProjectPermissions.visible_projects(self.user)
        if exclude is not None:
            readable = readable.exclude(pk=exclude.pk)
        found: dict[int, dict] = {}
        condition = self._project_condition(uri, namespace)
        if condition is not None:
            for row in readable.filter(condition).values("pk", "slug", "uri", "namespace"):
                entry = found.setdefault(row["pk"], self._entry(row["slug"]))
                entry["uri"] = bool(uri) and row["uri"] == uri
                entry["namespace"] = bool(namespace) and self._same_namespace(row, namespace)
        elements = sorted({e for e in element_uris if is_absolute_uri(e)})
        if elements:
            counts = (
                Resource.objects.filter(project__in=readable.values("pk"), local_id__in=elements)
                .values("project_id", "project__slug")
                .annotate(n=Count("pk"))
            )
            for row in counts:
                found.setdefault(row["project_id"], self._entry(row["project__slug"]))["elements"] = row["n"]
        if not found:
            return []
        titles = dict(Project.objects.filter(pk__in=found).values_list("pk", "title"))
        return sorted(
            ({**entry, "title": titles.get(pk) or {}} for pk, entry in found.items()), key=lambda e: e["project"]
        )

    def for_project(self, project: Project) -> list[dict]:
        """Project create/settings (D4): overlaps of its own stored namespace and URI; nothing when both are derived."""
        if not (project.namespace or project.uri):
            return []
        return [
            {"code": "uri_overlap", **entry}
            for entry in self.overlaps(uri=project.uri, namespace=project.namespace, exclude=project)
        ]

    @staticmethod
    def _entry(slug: str) -> dict:
        return {"project": slug, "uri": False, "namespace": False, "elements": 0}

    @staticmethod
    def _derived_slug(namespace: str) -> str | None:
        """The slug whose conserFAIRy namespace (`BASE_URI + slug + "/"`, never stored) equals `namespace`, if any."""
        base = settings.BASE_URI
        if namespace.startswith(base) and namespace.endswith("/") and "/" not in namespace[len(base) : -1]:
            return namespace[len(base) : -1] or None
        return None

    def _same_namespace(self, row: dict, namespace: str) -> bool:
        return row["namespace"] == namespace or (
            row["namespace"] is None and row["slug"] == self._derived_slug(namespace)
        )

    def _project_condition(self, uri: str | None, namespace: str | None) -> Q | None:
        conditions = []
        if uri:
            conditions.append(Q(uri=uri))
        if namespace:
            conditions.append(Q(namespace=namespace))
            slug = self._derived_slug(namespace)
            if slug:
                conditions.append(Q(namespace__isnull=True, slug=slug))
        if not conditions:
            return None
        condition = conditions[0]
        for other in conditions[1:]:
            condition |= other
        return condition
