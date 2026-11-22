"""Readable projects that already use the same URIs (WP-072 D1–D4): a warning, never a refusal. Holding a URI says nothing about
authorship. Only projects the user can read are checked (D2): anything else would reveal that a private project holds a URI."""

from django.conf import settings
from django.db.models import Count, Q

from core.models import Project, Resource
from core.permissions import ProjectPermissions
from core.services.identifiers import PlatformUri, UriBuilder, is_absolute_uri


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
        derived = self._derived(namespace) if namespace else None
        condition = self._project_condition(uri, namespace, derived)
        if condition is not None:
            for row in readable.filter(condition).values("pk", "slug", "uri", "namespace", "organisation__segment"):
                entry = found.setdefault(row["pk"], self._entry(row["slug"]))
                entry["uri"] = bool(uri) and row["uri"] == uri
                entry["namespace"] = bool(namespace) and self._same_namespace(row, namespace, derived)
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
    def _derived(namespace: str) -> PlatformUri | None:
        """The project whose conserFAIRy namespace (`BASE_URI + [segment + "/"] + slug + "/"`, never stored) equals `namespace`,
        as (segment, slug); the first path segment decides, as in `UriBuilder.parse` (ADR-0026 C8)."""
        base = settings.BASE_URI
        if not (namespace.startswith(base) and namespace.endswith("/")):
            return None
        parts = namespace[len(base) : -1].split("/")
        segment = parts[0] if len(parts) == 2 and UriBuilder().is_organisation_segment(parts[0]) else None
        if not all(parts) or len(parts) != (2 if segment else 1):
            return None
        return PlatformUri(segment, parts[-1], "")

    @staticmethod
    def _same_namespace(row: dict, namespace: str, derived: PlatformUri | None) -> bool:
        return row["namespace"] == namespace or (
            row["namespace"] is None
            and derived is not None
            and (row["organisation__segment"], row["slug"]) == (derived.segment, derived.slug)
        )

    @staticmethod
    def _project_condition(uri: str | None, namespace: str | None, derived: PlatformUri | None) -> Q | None:
        conditions = []
        if uri:
            conditions.append(Q(uri=uri))
        if namespace:
            conditions.append(Q(namespace=namespace))
            if derived:
                conditions.append(Q(namespace__isnull=True) & derived.projects())
        if not conditions:
            return None
        condition = conditions[0]
        for other in conditions[1:]:
            condition |= other
        return condition
