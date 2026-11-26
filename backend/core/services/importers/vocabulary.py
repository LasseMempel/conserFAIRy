"""Vocabulary RDF import in modes frozen/continued (WP-014, ADR-0020): project + concepts + import report + base release."""

from typing import Literal

from rdflib import Graph

from core.models import Project
from core.schemas.skos import CONCEPT
from core.services.importers.base import ProjectImportService
from core.services.importers.mapping import MappedImport
from core.services.importers.skos import SkosMapper

Mode = Literal["frozen", "continued"]


class VocabularyImportService(ProjectImportService):
    kind = Project.Kind.VOCABULARY
    label_field = "prefLabel"
    match_fields = {CONCEPT: "exactMatch"}

    def map(self, graph: Graph, mode: str) -> MappedImport:
        return SkosMapper(graph).map()
