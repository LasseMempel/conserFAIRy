"""A newer edition of a frozen vocabulary or ontology becomes a new release of the same project (WP-098, ADR-0025 B5).

Same reader and mapper as the import (ADR-0018: safe parsing, size limit, no network); the file must describe the project's scheme or
ontology and carry a new version (given in the upload when the file has none). The resources follow the edition (`EditionWriter`),
title, description, license and further metadata come from the file, a provenance entry is appended and `import_report` replaced.
Authorization (owner) is done by the caller.
"""

from django.db import transaction
from rdflib import OWL, Graph, URIRef

from core.models import Project, Release
from core.services.editions import EditionWriter
from core.services.errors import Conflict, ErrorItem, Invalid
from core.services.identifiers import UriBuilder, same_iri
from core.services.importers.base import ProjectImportService, DryRun
from core.services.importers.mapping import MappedImport
from core.services.importers.ontology import OntologyImportService
from core.services.importers.rdf import RdfReader
from core.services.importers.vocabulary import VocabularyImportService
from core.services.releases import ReleaseService
from core.services.headers import ProjectHeaderService

IMPORTERS = {Project.Kind.VOCABULARY: VocabularyImportService, Project.Kind.ONTOLOGY: OntologyImportService}
FROZEN = Project.Origin.FROZEN


class EditionImportService:
    def __init__(self, user=None):
        self.user = user

    def run(
        self, project: Project, content: bytes, filename: str, version: str | None = None, dry_run: bool = False
    ) -> dict:
        if project.kind not in IMPORTERS:
            raise Invalid("Only vocabularies and ontologies receive newer editions.", code="edition.wrong_kind")
        if project.origin != FROZEN:
            raise Conflict(
                "Only projects imported as read-only receive newer editions; publish a new version instead.",
                code="edition.not_frozen",
            )
        importer = IMPORTERS[project.kind](self.user)
        graph = RdfReader().read(content, filename)
        result = importer.map(graph, FROZEN)
        result.report["mode"] = FROZEN
        self._require_same_subject(project, result)
        version = self._version(graph, result, version)
        importer.refuse_platform_uris(result, FROZEN)
        importer.prepare(result)
        report = {}
        try:
            with transaction.atomic():
                locked = Project.objects.select_for_update().get(
                    pk=project.pk
                )  # one edition or write at a time (ADR-0024)
                if Release.objects.filter(project=locked, version=version).exists():
                    raise Conflict(
                        f"Version {version!r} already exists.",
                        field="version",
                        code="edition.version_exists",
                        params={"version": version},
                    )
                diff = EditionWriter(locked, self.user).apply(result.items, result.deprecations)
                self._update_project(locked, importer, result)
                importer.after_create(locked, result)  # ontologies: `imports` follow the edition's owl:imports
                ReleaseService(self.user).create_base(locked, version, result.version_iri)
                report = {**result.report, "edition": diff.report(version, importer.label_field)}
                if dry_run:
                    raise DryRun
        except DryRun:
            pass
        return report

    @staticmethod
    def _require_same_subject(project: Project, result: MappedImport) -> None:
        """The file must describe this project's scheme or ontology."""
        if not same_iri(result.source_uri, UriBuilder().project_uri(project)):
            raise Invalid(
                "This file describes something else.",
                [
                    ErrorItem(
                        f"The file is about {result.source_uri}; this project is {UriBuilder().project_uri(project)}.",
                        "edition.other_subject_hint",
                    )
                ],
                field="file",
                code="edition.other_subject",
            )

    @staticmethod
    def _version(graph: Graph, result: MappedImport, given: str | None) -> str:
        """The version given in the upload (prefilled from the file), else the file's owl:versionInfo (decision 3)."""
        stated = graph.value(URIRef(result.source_uri), OWL.versionInfo)
        version = (given or "").strip() or (result.version if stated is not None else "")
        if not version:
            raise Invalid(
                "This file has no version.",
                [ErrorItem("Give the version of this edition.", "edition.version_hint")],
                field="version",
                code="edition.version_missing",
            )
        return version

    @staticmethod
    def _update_project(project: Project, importer: ProjectImportService, result: MappedImport) -> None:
        fields = ProjectHeaderService.project_fields(result.header)
        for name, value in fields.items():
            setattr(project, name, value)
        project.languages = importer.languages(result)
        project.provenance = [
            *project.provenance,
            importer.provenance(result, next(iter(fields["title"].values()), project.slug)),
        ]
        project.import_report = result.report
        project.save(update_fields=[*fields, "languages", "provenance", "import_report", "updated_at"])
