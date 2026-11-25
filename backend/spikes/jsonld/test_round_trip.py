"""WP-214 tests: fixed-form JSON-LD read as RDF equals today's export (one record, one concept, one class, one shape set), with the
network blocked (ADR-0018). Spike code (D2): removed with `spikes/jsonld/`."""

import json
from pathlib import Path

import pytest
from django.conf import settings
from django.core.management import call_command
from rdflib import Graph, URIRef
from rdflib.namespace import SH, SKOS

from core.models import Project
from core.services.exporters.ontology import OntologyExport
from core.services.exporters.resources import ProjectContent
from core.services.exporters.vocabulary import VocabularyExport
from core.services.importers.shacl import ShaclProfileMapper
from core.services.profile_tree import ProfileTree
from spikes.jsonld.alignment import AlignmentCheck
from spikes.jsonld.compare import RecordFormats, diff, expand
from spikes.jsonld.records import RecordContext
from spikes.jsonld.resources import ResourceContext, ResourceConverter
from spikes.jsonld.shapes import FixedShapes, UnknownPredicate

KUR = "https://www.w3id.org/conservation/terms/ontology/"
SEEDS = Path(settings.FIXTURES_DIR) / "seeds"


@pytest.fixture(autouse=True)
def _offline(no_network):
    return no_network


def kur_shapes() -> tuple[Graph, FixedShapes]:
    graph = Graph().parse(SEEDS / "kur-shapes.ttl")
    own = {prefix: str(ns) for prefix, ns in graph.namespaces() if prefix in ("kur", "kurshape", "unit", "crm")}
    return graph, FixedShapes(own)


@pytest.mark.django_db
def test_records_concepts_and_classes_read_as_today():
    call_command("seed_demo")
    formats = RecordFormats(Project.objects.get(slug="kur-example"))
    differences = [formats.compare(*row) for row in formats.rows()]
    assert len(differences) == 26 and all(d.isomorphic for d in differences)
    # app-only data stays out of the RDF: the reserved key is not in the context
    doc = formats.document("T1", {"technik": [{"uri": "https://example.org/c", "unverified": True}]}, KUR + "Eingriff")
    assert doc["technik"][0]["_app"] == {"unverified": True}
    assert formats.compare(
        "T1", {"technik": [{"uri": "https://example.org/c", "unverified": True}]}, KUR + "Eingriff"
    ).isomorphic

    concept = _entries("conservation-thesaurus", VocabularyExport, SKOS.Concept)
    assert concept == {str(p) for p in (SKOS.inScheme, SKOS.narrower, SKOS.topConceptOf)}  # derived (ADR-0011)
    assert _entries("kur-data-model", OntologyExport, URIRef("http://www.w3.org/2002/07/owl#Class")) == set()


def _entries(slug: str, export, type_iri) -> set[str]:
    """Expands every entry of the type; returns the predicates only today's export has (it must hold everything expanded)."""
    content = ProjectContent.live(Project.objects.get(slug=slug))
    today = Graph().parse(data=export(content).body("ttl"), format="turtle")
    converter, expanded = ResourceConverter(content.namespace), Graph()
    for row in (r for r in content.rows if r["type"] == str(type_iri)):
        context = ResourceContext(row["type"], content.namespace).build()
        expanded += expand(converter.convert(row), context)
    only_today, only_jsonld = diff(today, expanded)
    assert only_jsonld == []
    entries = {s for s in expanded.subjects()}
    return {str(p) for s, p, _ in today if s in entries} - {str(p) for p in expanded.predicates()}


def test_shapes_round_trip_in_one_fixed_form():
    graph, shapes = kur_shapes()
    doc = shapes.write(graph)
    back = shapes.read(json.loads(json.dumps(doc)))
    assert diff(graph, back) == ([], [])
    assert shapes.write(back) == doc  # one form: writing the read document again gives the same JSON
    graph.add((URIRef(KUR + "x"), URIRef("https://example.org/misspelt"), URIRef(KUR + "y")))
    with pytest.raises(UnknownPredicate):
        shapes.write(graph)


@pytest.mark.django_db
def test_class_forms_and_record_context_follow_from_stored_shapes():
    """The stored JSON-LD read back through today's mapper gives the class forms, and from them the same record context."""
    call_command("seed_demo")
    graph, shapes = kur_shapes()
    forms = ShaclProfileMapper(shapes.read(shapes.write(graph))).map().extra["class_forms"]
    formats = RecordFormats(Project.objects.get(slug="kur-example"))
    for form in forms:
        assert RecordContext(ProfileTree(form["fields"]), formats.namespace).build() == formats.contexts[form["class"]]


def test_alignment_rules_as_shapes_find_planted_errors():
    ontology = Graph().parse(SEEDS / "kur-ontologie.ttl")
    for path in sorted((SEEDS / "cidoc").glob("*.rdf")):
        ontology.parse(path)
    graph, _ = kur_shapes()
    contact = next(graph.subjects(SH.path, URIRef(KUR + "ansprechperson")))
    graph.set((contact, SH["class"], URIRef(KUR + "Probe")))
    treated = next(graph.subjects(SH.path, URIRef(KUR + "behandeltesObjekt")))
    graph.set((treated, SH.path, URIRef(KUR + "beleuchtungsstaerke")))
    found = AlignmentCheck().run(graph, ontology)
    assert [(f.code, f.path.rsplit("/", 1)[-1]) for f in found] == [
        ("profile.domain", "beleuchtungsstaerke"),
        ("profile.range", "ansprechperson"),
        ("profile.value_kind", "beleuchtungsstaerke"),
    ]
