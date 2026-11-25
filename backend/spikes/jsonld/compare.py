"""WP-214 tasks 1 and 4 (spike): today's record RDF against the expanded fixed-form JSON-LD, and pyshacl on the expanded data."""

import json
import time
from dataclasses import dataclass, field

from pyshacl import validate
from rdflib import Graph, URIRef
from rdflib.compare import graph_diff, to_isomorphic

from core.models import Project, Resource
from core.services.exporters.records import RecordRdfWriter
from core.services.record_export import RecordExportService
from spikes.jsonld.records import RecordContext, RecordConverter


@dataclass
class Difference:
    record: str
    only_today: list[str] = field(default_factory=list)
    only_jsonld: list[str] = field(default_factory=list)

    @property
    def isomorphic(self) -> bool:
        return not self.only_today and not self.only_jsonld


def expand(doc: dict, context: dict) -> Graph:
    """rdflib's built-in JSON-LD parser (D3 (a)); the context is passed inline, never fetched (ADR-0018)."""
    return Graph().parse(data=json.dumps({"@context": context, **doc}), format="json-ld")


def diff(today: Graph, other: Graph) -> tuple[list[str], list[str]]:
    _, left, right = graph_diff(to_isomorphic(today), to_isomorphic(other))
    return sorted(" ".join(t.n3() for t in triple) for triple in left), sorted(
        " ".join(t.n3() for t in triple) for triple in right
    )


class RecordFormats:
    """Both formats of the records of one documentation project, against the profile release it pins."""

    def __init__(self, project: Project):
        self.project = project
        self.release = RecordExportService(project).records.profile().release
        probe = RecordRdfWriter(project, self.release)
        self.namespace, self.ranges, self.trees = probe.namespace, probe.ranges, probe.trees
        self.contexts = {cls: RecordContext(tree, self.namespace).build() for cls, tree in self.trees.items()}

    def writer(self) -> RecordRdfWriter:
        return RecordRdfWriter(self.project, self.release)

    def today(self, local_id: str, data: dict, type_iri: str) -> Graph:
        writer = self.writer()
        writer.add(local_id, data, type_iri)
        return writer.graph

    def document(self, local_id: str, data: dict, type_iri: str) -> dict:
        return RecordConverter(self.trees[type_iri], self.ranges).convert(local_id, data, type_iri)

    def jsonld(self, local_id: str, data: dict, type_iri: str) -> Graph:
        return expand(self.document(local_id, data, type_iri), self.contexts[type_iri])

    def compare(self, local_id: str, data: dict, type_iri: str) -> Difference:
        left, right = diff(self.today(local_id, data, type_iri), self.jsonld(local_id, data, type_iri))
        return Difference(local_id, left, right)

    def rows(self):
        return (
            Resource.objects.filter(project=self.project).order_by("local_id").values_list("local_id", "data", "type")
        )


class ShaclCheck:
    """pyshacl with today's shapes (root shapes targeted at the records of the graph, as `RecordExportService.shacl`)."""

    def __init__(self, formats: RecordFormats):
        self.shapes = RecordExportService.shapes(formats.release)

    def run(self, data: Graph, records: dict[URIRef, str]) -> tuple[bool, int]:
        targets = _Targets(records)
        shapes = RecordExportService.targeted(Graph() + self.shapes, targets)
        conforms, report, _ = validate(data, shacl_graph=shapes, inference="none", allow_warnings=True)
        return bool(conforms), len(list(report.subjects(predicate=None, object=_RESULT)))


_RESULT = URIRef("http://www.w3.org/ns/shacl#ValidationResult")


@dataclass
class _Targets:
    records: dict  # the only attribute `RecordExportService.targeted` reads


def timed(run, repeat: int = 1) -> float:
    """Seconds per run (best of `repeat`)."""
    best = None
    for _ in range(repeat):
        start = time.perf_counter()
        run()
        elapsed = time.perf_counter() - start
        best = elapsed if best is None else min(best, elapsed)
    return best
