"""Downloads of a project (WP-036 D2, WP-047 D1, Q151): one per project (its current state) and one per release (its snapshot)
under one route for every kind; the kind chooses the download (vocabularies: SKOS + CSV, ontologies: OWL + RDF/XML, forms: SHACL,
documentation: the records) and the download its formats and the kind in the file name (D2). Authorization by the caller: the
service is built from `ProjectService.get` (core/api/rdf.py), so a cached current state is never served past the read
permission; the built-on releases an ontology names are those the caller can read, so they are part of the cache key."""

from core.models import Project
from core.services.errors import Invalid
from core.services.exporters.ontology import OntologyExport
from core.services.exporters.output import ExportCache
from core.services.exporters.resources import BuiltOn, ProjectContent
from core.services.exporters.shacl import ProfileSource, ShaclProfileWriter
from core.services.exporters.vocabulary import VocabularyExport
from core.services.identifiers import UriBuilder
from core.services.profiles import ProfileService
from core.services.record_export import RecordExportService
from core.services.releases import ReleaseService

RDF_FORMATS = ("ttl", "jsonld")


class EntriesDownload:
    """Vocabularies and ontologies: the writer of the kind on the live rows or a release snapshot (`ProjectContent`)."""

    writer: type[VocabularyExport] | type[OntologyExport]

    def __init__(self, project: Project, user=None):
        self.project, self.built_on = project, BuiltOn(user)

    def cache_key(self, fmt: str, imports: tuple[str, ...]) -> str:
        """Every input of the current state: entries (`revision`, bumped by every write), header and languages (`updated_at`),
        URIs (namespace, organisation segment), the cited built-on releases."""
        p = self.project
        return ExportCache.key(
            "project-rdf", p.pk, p.slug, p.revision, p.updated_at.isoformat(), UriBuilder().project_uri(p), imports, fmt
        )

    def live(self, fmt: str) -> str:
        imports = self.built_on.live(self.project)
        return ExportCache.get_or_set(
            self.cache_key(fmt, imports), lambda: self.writer(ProjectContent.live(self.project, imports)).body(fmt)
        )

    def release(self, version: str, fmt: str) -> str:
        release = ReleaseService.get(self.project, version)
        return self.writer(ProjectContent.of_release(release, self.built_on.of_release(release))).body(fmt)

    def etag(self) -> None:
        return None


class VocabularyDownload(EntriesDownload):
    writer = VocabularyExport
    NAME, FORMATS = writer.NAME, writer.FORMATS


class OntologyDownload(EntriesDownload):
    writer = OntologyExport
    NAME, FORMATS = writer.NAME, writer.FORMATS


class FormDownload:
    """Forms: the SHACL profile (docs/import-formats.md § SHACL profile) of the working copy or of a release; the working copy
    is not cached but carries the ETag of the profile (ADR-0015)."""

    NAME, FORMATS = "shacl", RDF_FORMATS

    def __init__(self, project: Project, user=None):
        self.project = project

    def live(self, fmt: str) -> str:
        return ShaclProfileWriter(ProfileService.get(self.project)).write(fmt)

    def release(self, version: str, fmt: str) -> str:
        return ShaclProfileWriter(ProfileSource.of_release(ReleaseService.get(self.project, version))).write(fmt)

    def etag(self) -> str:
        return ProfileService.etag(ProfileService.get(self.project).project, "shapes")


class RecordsDownload:
    """Documentation: all records (cached per project state, `RecordExportService.cached`) or those of a release."""

    NAME, FORMATS = "records", RDF_FORMATS

    def __init__(self, project: Project, user=None):
        self.records = RecordExportService(project, user)

    def live(self, fmt: str) -> str:
        return self.records.cached("export", fmt, lambda: self.records.all().serialize(fmt))

    def release(self, version: str, fmt: str) -> str:
        return self.records.release(version).serialize(fmt)

    def etag(self) -> None:
        return None


DOWNLOADS = {
    Project.Kind.VOCABULARY: VocabularyDownload,
    Project.Kind.ONTOLOGY: OntologyDownload,
    Project.Kind.PROFILE: FormDownload,
    Project.Kind.DOCUMENTATION: RecordsDownload,
}


class ProjectRdfService:
    def __init__(self, project: Project, user=None):
        self.project = project
        self.download = DOWNLOADS[project.kind](project, user)
        self.NAME = self.download.NAME

    def _require_format(self, fmt: str) -> None:
        if fmt not in self.download.FORMATS:
            raise Invalid(
                "This project has no download in this format.",
                code="export.wrong_kind",
                params={"kind": self.project.kind, "format": fmt},
            )

    def etag(self, fmt: str) -> str | None:
        """The ETag of the current state, where the kind has one (forms)."""
        self._require_format(fmt)
        return self.download.etag()

    def live(self, fmt: str) -> str:
        self._require_format(fmt)
        return self.download.live(fmt)

    def release(self, version: str, fmt: str) -> str:
        """The release exactly as released (immutable snapshot)."""
        self._require_format(fmt)
        return self.download.release(version, fmt)
