"""Extract references from resource data into ResourceLink rows (ADR-0015)."""
from collections.abc import Callable

from core.models import Project, Resource, ResourceLink
from core.schemas.registry import registry
from core.schemas.skos import BROADER

Resolver = Callable[[str], Resource | None]


def is_absolute_uri(value: str) -> bool:
    return value.startswith(("http://", "https://", "urn:"))


class LinkBuilder:
    """Turns `{"ref"}`/`{"uri"}` values into unsaved ResourceLink rows and reports unknown references."""

    def __init__(self, project: Project, resolve_local: Resolver):
        self.project = project
        self.resolve_local = resolve_local

    def resolve_uri(self, uri: str) -> Resource | None:
        same = self.resolve_local(uri)
        if same is not None:
            return same
        matches = list(Resource.objects.filter(local_id=uri).exclude(project=self.project)[:2])
        return matches[0] if len(matches) == 1 else None

    def build(self, source: Resource, data: dict) -> tuple[list[ResourceLink], list[str]]:
        links, errors = [], []
        for prop in registry.ref_properties(source.type):
            values = data.get(prop.name)
            if values is None:
                continue
            for value in values if isinstance(values, list) else [values]:
                link, error = self._link(source, prop.name, prop.iri, value)
                if error:
                    errors.append(error)
                else:
                    links.append(link)
        return links, errors

    def _link(self, source: Resource, name: str, iri: str, value: dict) -> tuple[ResourceLink | None, str | None]:
        if "ref" in value:
            target = self.resolve_local(value["ref"])
            if target is None:
                return None, f"{name}: no resource {value['ref']!r} in this project"
            uri = value["ref"] if is_absolute_uri(value["ref"]) else ""
            return ResourceLink(source=source, property=iri, target=target, target_uri=uri), None
        if iri == BROADER:
            return None, f"{name}: the parent must be a concept of the same project (use \"ref\")"
        return ResourceLink(source=source, property=iri, target=self.resolve_uri(value["uri"]),
                            target_uri=value["uri"]), None
