"""Downloads of a project's entries (WP-036 D2, Q151): one per project (its current state) and one per release (its snapshot); the
project kind chooses the writer. Authorization by the caller: the service is built from `ProjectService.get` (core/api/rdf.py), so
the cached current state is never served past the read permission."""

from core.models import Project
from core.services.errors import Invalid
from core.services.exporters.output import ExportCache
from core.services.exporters.resources import ProjectContent
from core.services.exporters.vocabulary import VocabularyExport
from core.services.identifiers import UriBuilder
from core.services.releases import ReleaseService

WRITERS = {Project.Kind.VOCABULARY: VocabularyExport}


class ProjectRdfService:
    def __init__(self, project: Project):
        if project.kind not in WRITERS:
            raise Invalid(
                "This project has no download in this format yet.",
                code="export.wrong_kind",
                params={"kind": project.kind},
            )
        self.project = project
        self.writer = WRITERS[project.kind]

    def cache_key(self, fmt: str) -> str:
        """Every input of the current state: entries (`revision`, bumped by every write), header and languages (`updated_at`),
        URIs (namespace, organisation segment)."""
        p = self.project
        return ExportCache.key(
            "project-rdf", p.pk, p.slug, p.revision, p.updated_at.isoformat(), UriBuilder().project_uri(p), fmt
        )

    def live(self, fmt: str) -> str:
        return ExportCache.get_or_set(
            self.cache_key(fmt), lambda: self.writer(ProjectContent.live(self.project)).body(fmt)
        )

    def release(self, version: str, fmt: str) -> str:
        """The release exactly as released (immutable snapshot)."""
        return self.writer(ProjectContent.of_release(ReleaseService.get(self.project, version))).body(fmt)
