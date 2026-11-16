"""SHACL profile import in modes frozen/continued (WP-016, ADR-0019, Q33): profile project + Profile + base release."""

from typing import Literal

from django.contrib.auth.models import AnonymousUser
from rdflib import Graph

from core.models import Project, Release
from core.permissions import ProjectPermissions
from core.services.errors import ErrorItem, Invalid
from core.services.identifiers import UriBuilder, same_iri
from core.services.importers.base import ProjectImportService
from core.services.importers.mapping import MAX_LISTED, MappedImport
from core.services.importers.shacl import ShaclProfileMapper
from core.services.profiles import ProfileService
from core.services.releases import ReleaseService
from core.services.sources.service import VocabularySourceService

Mode = Literal["frozen", "continued"]


class ProfileImportService(ProjectImportService):
    kind = Project.Kind.PROFILE
    label_field = "label"

    def __init__(self, user=None):
        super().__init__(user)
        self.ontology_release: Release | None = None

    def map(self, graph: Graph, mode: str) -> MappedImport:
        return ShaclProfileMapper(graph).map()

    def _namespace(self, result: MappedImport, mode: str, given: str | None) -> str | None:
        return None  # profiles mint no element URIs

    def prepare(self, result: MappedImport) -> None:
        """The ontology must be in the app and visible to the importer (Q33-D5); report paths and bindings it cannot resolve."""
        user = self.user or AnonymousUser()
        ontologies = ProjectPermissions.visible_projects(user).filter(kind=Project.Kind.ONTOLOGY)
        uris = UriBuilder()
        iri = result.extra["ontology"]
        project = next((p for p in ontologies if same_iri(uris.project_uri(p), iri)), None)
        if project is None:
            raise Invalid(
                "Import the ontology first.",
                [
                    ErrorItem(
                        f"No ontology project with the IRI {iri} is available to you.", "import.ontology_not_available"
                    )
                ],
                code="import.ontology_first",
            )
        self.ontology_release = Release.objects.filter(project=project).order_by("created_at", "pk").last()
        if self.ontology_release is None:
            raise Invalid(
                "The ontology has no release yet.",
                [
                    ErrorItem(
                        f"Create a release of {project.slug!r} first; profiles reference releases.",
                        "import.ontology_publish_first",
                        {"title": project.title},
                    )
                ],
                code="import.ontology_unreleased",
            )
        known = ReleaseService.resources_by_uri(self.ontology_release)  # by URI, not local id (Q80)
        fields = [f for form in result.extra["class_forms"] for f in form["fields"]]
        outside = sorted({step["property"] for f in fields for step in f["path"]} - known.keys())
        sources = VocabularySourceService(user)
        schemes = sorted({b["scheme"] for f in fields for b in f.get("bindings", [])})
        result.report.update(
            ontology_project=project.slug,
            ontology_version=self.ontology_release.version,
            properties_outside_ontology=outside[:MAX_LISTED],
            properties_outside_ontology_total=len(outside),
            bindings_without_source=[s for s in schemes if sources.by_scheme(s) is None],
        )

    def after_create(self, project: Project, result: MappedImport) -> None:
        extra = result.extra
        ProfileService(self.user).create(project, self.ontology_release, extra["class_forms"], extra["default_class"])
