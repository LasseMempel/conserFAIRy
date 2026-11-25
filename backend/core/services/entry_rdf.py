"""The RDF of one entry of a vocabulary or ontology (WP-212): a term, class or property exactly as the kind's writer puts it into
the project download (`VocabularyExport`, `OntologyExport`), without the project's own header; as it is now or from a release
snapshot (Q153: a release answers its snapshot row). Records: `RecordExportService.record` and `.release_record`. Authorization
by the caller (`ProjectService.get` first, core/api/rdf.py); one row, never cached."""

import re
from dataclasses import replace

from core.models import Project
from core.services.errors import Invalid, NotFound
from core.services.exporters.ontology import OntologyExport
from core.services.exporters.resources import ProjectContent
from core.services.exporters.vocabulary import VocabularyExport
from core.services.releases import ReleaseService

WRITERS = {Project.Kind.VOCABULARY: VocabularyExport, Project.Kind.ONTOLOGY: OntologyExport}
UNSAFE_IN_FILE_NAME = re.compile(r"[^A-Za-z0-9._~-]+")


class EntryRdfService:
    def __init__(self, project: Project):
        writer = WRITERS.get(project.kind)
        if writer is None:
            raise Invalid(
                "Only terms, classes and properties have this download; records have their own.",
                code="export.wrong_kind",
                params={"kind": project.kind},
            )
        self.project, self.writer, self.NAME = project, writer, writer.NAME

    def live(self, local_id: str, fmt: str) -> str:
        return self._write(ProjectContent.live(self.project, only=local_id), fmt)

    def release(self, version: str, local_id: str, fmt: str) -> str:
        content = ProjectContent.of_release(ReleaseService.get(self.project, version))
        return self._write(replace(content, rows=[r for r in content.rows if r["local_id"] == local_id]), fmt)

    def _write(self, content: ProjectContent, fmt: str) -> str:
        if not content.rows:
            raise NotFound("Resource not found.", code="resource.not_found")
        return self.writer(content).body(fmt, header=False)

    @staticmethod
    def file_part(local_id: str) -> str:
        """The entry in the file name: a notation as it is, a kept URI by its last segment (`RdfOutput.file_name` needs no
        further encoding)."""
        last = re.split(r"[/#:]", local_id.rstrip("/#:"))[-1]
        return UNSAFE_IN_FILE_NAME.sub("-", last)[:100] or "entry"
