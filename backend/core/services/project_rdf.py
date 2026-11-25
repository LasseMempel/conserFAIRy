"""Downloads of a project's entries (WP-036 D2, Q151): one per project (its current state) and one per release (its snapshot); the
project kind chooses the writer (vocabularies: SKOS + CSV, ontologies: OWL, WP-179) and the writer its formats. Authorization by the
caller: the service is built from `ProjectService.get` (core/api/rdf.py), so the cached current state is never served past the read
permission; the built-on releases an ontology names are those the caller can read, so they are part of the cache key."""

from core.models import Project
from core.services.errors import Invalid
from core.services.exporters.ontology import OntologyExport
from core.services.exporters.output import ExportCache
from core.services.exporters.resources import BuiltOn, ProjectContent
from core.services.exporters.vocabulary import VocabularyExport
from core.services.identifiers import UriBuilder
from core.services.releases import ReleaseService

WRITERS = {Project.Kind.VOCABULARY: VocabularyExport, Project.Kind.ONTOLOGY: OntologyExport}


class ProjectRdfService:
    def __init__(self, project: Project, user=None):
        if project.kind not in WRITERS:
            raise self._wrong_kind(project)
        self.project = project
        self.writer = WRITERS[project.kind]
        self.built_on = BuiltOn(user)

    @staticmethod
    def _wrong_kind(project: Project, fmt: str | None = None) -> Invalid:
        return Invalid(
            "This project has no download in this format yet.",
            code="export.wrong_kind",
            params={"kind": project.kind, **({"format": fmt} if fmt else {})},
        )

    def _require_format(self, fmt: str) -> None:
        if fmt not in self.writer.FORMATS:
            raise self._wrong_kind(self.project, fmt)

    def cache_key(self, fmt: str, imports: tuple[str, ...]) -> str:
        """Every input of the current state: entries (`revision`, bumped by every write), header and languages (`updated_at`),
        URIs (namespace, organisation segment), the cited built-on releases."""
        p = self.project
        return ExportCache.key(
            "project-rdf", p.pk, p.slug, p.revision, p.updated_at.isoformat(), UriBuilder().project_uri(p), imports, fmt
        )

    def live(self, fmt: str) -> str:
        self._require_format(fmt)
        imports = self.built_on.live(self.project)
        return ExportCache.get_or_set(
            self.cache_key(fmt, imports), lambda: self.writer(ProjectContent.live(self.project, imports)).body(fmt)
        )

    def release(self, version: str, fmt: str) -> str:
        """The release exactly as released (immutable snapshot)."""
        self._require_format(fmt)
        release = ReleaseService.get(self.project, version)
        return self.writer(ProjectContent.of_release(release, self.built_on.of_release(release))).body(fmt)
