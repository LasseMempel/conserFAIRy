"""Extract references from resource data into ResourceLink rows (ADR-0015)."""

from collections.abc import Callable
from functools import cached_property

from core.models import Project, Resource, ResourceLink
from core.schemas.registry import expand, registry
from core.schemas.skos import BROADER
from core.services.connections import ProjectConnections
from core.permissions import ProjectPermissions
from core.services.identifiers import UriBuilder, is_absolute_uri
from core.services.releases import ReleaseService

Resolver = Callable[[str], Resource | None]
IS_REPLACED_BY = expand("dcterms:isReplacedBy")


class LinkBuilder:
    """Turns `{"ref"}`/`{"uri"}` values into unsaved ResourceLink rows and reports unknown references.

    URIs are not unique across projects (WP-072). A `{uri}` resolves to (1) this project, else (2) the single match among the
    connected projects the writer can read (`ProjectConnections`), else (3) the single match among public projects; anything
    else stays an unresolved link (`target` empty, `target_uri` kept). A private project never becomes the target otherwise."""

    def __init__(self, project: Project, resolve_local: Resolver, user=None):
        self.project = project
        self.resolve_local = resolve_local
        self.user = user
        self.uris = UriBuilder()

    @cached_property
    def connected(self) -> set[int]:
        return ProjectConnections(self.project, self.user).project_ids()

    def resolve_uri(self, uri: str) -> Resource | None:
        if self.uris.is_platform_uri(uri):
            return self._defining(uri)
        same = self.resolve_local(uri)
        if same is not None:
            return same
        others = Resource.objects.filter(local_id=uri).exclude(project=self.project)
        # One query per step, at most two rows each: "single match" needs no more, and public copies never crowd out a connected one.
        connected = list(others.filter(project__in=self.connected)[:2]) if self.connected else []
        if connected:
            return connected[0] if len(connected) == 1 else None
        public = list(others.filter(project__visibility=Project.Visibility.PUBLIC)[:2])
        return public[0] if len(public) == 1 else None

    def _defining(self, uri: str) -> Resource | None:
        """A conserFAIRy URI resolves to the project that defines it (ADR-0025 B1), if the writer can read it; never to a project
        that reuses it. Another project's URI resolves only within its latest release (ADR-0025 B4, Q82), except a record of a
        documentation project: a picked record is a link to a thing, released or not (WP-186 D1)."""
        parsed = self.uris.parse(uri)
        if parsed is None:
            return None
        if parsed.is_of(self.project) and self.project.namespace is None:
            return self.resolve_local(parsed.local_id)
        # Slug and organisation segment together (ADR-0026 C4): `…/leiza/x/ID` never resolves to a personal project `x`.
        defining = (
            ProjectPermissions.visible_projects(self.user)
            .filter(parsed.projects(), namespace__isnull=True, uri__isnull=True)
            .first()
        )
        if defining is None:
            return None
        found = Resource.objects.filter(project=defining, local_id=parsed.local_id)
        if defining.kind != Project.Kind.DOCUMENTATION:
            # Q82: other projects link only to released content; an unreleased one stays an unresolved URI, like an unknown one.
            found = found.filter(local_id__in=ReleaseService.latest_local_ids(defining))
        return found.select_related("project").first()

    @staticmethod
    def _values(source: Resource, data: dict):
        """(name, property IRI, reference) for every reference of the resource, incl. its replacement."""
        if source.replaced_by:
            yield "replaced_by", IS_REPLACED_BY, source.replaced_by
        for prop in registry.ref_properties(source.type):
            values = data.get(prop.name)
            for value in values if isinstance(values, list) else [values] if values is not None else []:
                yield prop.name, prop.iri, value

    def build(self, source: Resource, data: dict) -> tuple[list[ResourceLink], list[str]]:
        links, errors = [], []
        for name, iri, value in self._values(source, data):
            link, error = self._link(source, name, iri, value)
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
            return None, f'{name}: the parent must be a concept of the same project (use "ref")'
        return ResourceLink(
            source=source, property=iri, target=self.resolve_uri(value["uri"]), target_uri=value["uri"]
        ), None
