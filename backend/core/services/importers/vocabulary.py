"""Vocabulary RDF import in modes frozen/continued (WP-014, ADR-0020): project + concepts + import report + base release."""
from datetime import UTC, datetime
from typing import Literal

from django.db import transaction
from pydantic import TypeAdapter, ValidationError

from core.models import Project
from core.schemas.projects import Namespace
from core.services.errors import Conflict, Invalid
from core.services.importers.rdf import RdfReader
from core.services.importers.skos import SkosImport, SkosMapper
from core.services.projects import ProjectService
from core.services.releases import ReleaseService
from core.services.resources import ResourceService
from core.services.schemes import ConceptSchemeService

Mode = Literal["frozen", "continued"]
MAX_LANGUAGES = 20


class _DryRun(Exception):
    """Rolls back a complete import so a dry run reports exactly what a real import would do."""


class VocabularyImportService:
    def __init__(self, user=None):
        self.user = user

    def run(self, content: bytes, filename: str, slug: str, mode: Mode, namespace: str | None = None,
            visibility: str = "private", dry_run: bool = False) -> tuple[Project | None, dict]:
        result = SkosMapper(RdfReader().read(content, filename)).map()
        result.report["mode"] = mode
        if Project.objects.filter(slug=slug).exists():
            raise Conflict(f"Slug {slug!r} is already taken.")
        data = self._project_data(result, slug, mode, self._namespace(result, mode, namespace), visibility)
        try:
            with transaction.atomic():
                project = ProjectService(self.user).create(data)
                ResourceService(project, self.user).bulk_create(result.items, result.deprecations)
                ReleaseService(self.user).create_base(project, result.version)
                if dry_run:
                    raise _DryRun
        except _DryRun:
            return None, result.report
        return project, result.report

    @staticmethod
    def _namespace(result: SkosImport, mode: Mode, given: str | None) -> str | None:
        """continued: the confirmed or detected namespace for new concepts; frozen projects mint nothing."""
        if mode == "frozen":
            return None
        namespace = given or result.detected_namespace
        if not namespace:
            raise Invalid("No namespace found.", ["Give the namespace for new concepts (ends with '/' or '#')."])
        try:
            return TypeAdapter(Namespace).validate_python(namespace)
        except ValidationError as exc:
            raise Invalid("Invalid namespace.", [e["msg"] for e in exc.errors()]) from None

    @staticmethod
    def _project_data(result: SkosImport, slug: str, mode: Mode, namespace: str | None, visibility: str) -> dict:
        fields = ConceptSchemeService.project_fields(result.scheme)
        languages = sorted({lang for _, _, d in result.items for lang in d.get("prefLabel", {}) if lang != "und"})
        title = next(iter(fields["title"].values()), slug)
        publisher = "; ".join(agent["name"] for agent in result.scheme.get("publisher", []))
        provenance = {"source_uri": result.scheme_uri, "title": title, "license": result.report["license"]["found"],
                      "attribution": publisher, "retrieved_at": datetime.now(UTC).isoformat()}
        return {
            "slug": slug, "kind": Project.Kind.VOCABULARY, "origin": mode, "uri": result.scheme_uri, "namespace": namespace,
            "visibility": visibility, "languages": languages[:MAX_LANGUAGES] or ["de", "en"], "provenance": [provenance],
            "import_report": result.report, **fields,
        }
