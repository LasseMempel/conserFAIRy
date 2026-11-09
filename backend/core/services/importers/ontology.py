"""Ontology RDF import in modes frozen/continued/reused (WP-015, ADR-0014, ADR-0020)."""
from typing import Literal

from django.contrib.auth.models import AnonymousUser
from rdflib import Graph

from core.models import Project
from core.permissions import ProjectPermissions
from core.services.identifiers import UriBuilder
from core.services.importers.base import ProjectImportService
from core.services.importers.mapping import MappedImport
from core.services.importers.owl import OwlMapper

Mode = Literal["frozen", "continued", "reused"]


def _same_iri(a: str, b: str) -> bool:
    """Ontology IRIs are written with and without a trailing '/' or '#' (e.g. `http://www.cidoc-crm.org/cidoc-crm/`)."""
    return a.rstrip("/#") == b.rstrip("/#")


class OntologyImportService(ProjectImportService):
    kind = Project.Kind.ONTOLOGY
    label_field = "label"

    def __init__(self, user=None):
        super().__init__(user)
        self.resolved: list[Project] = []

    def map(self, graph: Graph, mode: str) -> MappedImport:
        return OwlMapper(graph, release=mode != Project.Origin.REUSED).map()

    def prepare(self, result: MappedImport) -> None:
        """`owl:imports` → ontology projects with that IRI the user may see (never fetched; no existence leak)."""
        visible = ProjectPermissions.visible_projects(self.user or AnonymousUser()).filter(kind=Project.Kind.ONTOLOGY)
        uris = UriBuilder()
        candidates = [(uris.project_uri(p), p) for p in visible]
        for entry in result.report["imports"]:
            match = next((p for uri, p in candidates if _same_iri(uri, entry["iri"])), None)
            if match is not None:
                entry.update(status="resolved", project=match.slug)
                self.resolved.append(match)

    def after_create(self, project: Project, result: MappedImport) -> None:
        project.imports.set(self.resolved)
