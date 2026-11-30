"""The RDF of one entry (WP-212): a term, class, property or record, live and per release (Q153: a release answers its snapshot
row), in every format, with the permissions of every export and the id checked before lookup."""

import pytest
from rdflib import RDF, Graph, Literal, URIRef
from rdflib.compare import isomorphic
from rdflib.namespace import OWL, RDFS, SKOS

from core.models import Membership
from core.services.entry_rdf import EntryRdfService
from core.services.projects import ProjectService
from core.services.records import RecordService
from core.services.releases import ReleaseService
from core.services.resources import ResourceService
from core.testing import client_for
from core.testing.records import DOC, NAME
from core.testing.vocabularies import NS

VOC = NS + "private-vocab/"
ONTO = NS + "entries/"
FORMATS = {"ttl": "turtle", "jsonld": "json-ld"}
READERS = [("anonymous", 404), ("other", 404), ("viewer", 200), ("owner", 200)]


@pytest.fixture(autouse=True)
def _offline(no_network):
    """Writing never fetches (ADR-0018)."""


@pytest.fixture
def voc(world, settings):
    """The private vocabulary with a parent and a child term."""
    settings.BASE_URI = NS
    users, projects = world
    service = ResourceService(projects["private"], users["editor"])
    service.create("skos:Concept", "AAAAAA", {"prefLabel": {"en": "Root"}})
    service.create("skos:Concept", "BBBBBB", {"prefLabel": {"en": "Child"}, "broader": {"ref": "AAAAAA"}})
    return users, projects


@pytest.fixture
def onto(world, settings):
    """A private ontology with a class and a property of two domain classes."""
    settings.BASE_URI = NS
    users, _ = world
    project = ProjectService(users["owner"]).create(
        {"slug": "entries", "kind": "ontology", "title": {"en": "Entries"}, "visibility": "private"}
    )
    Membership.objects.create(project=project, user=users["viewer"], role="viewer")
    service = ResourceService(project, users["owner"])
    service.create("owl:Class", "CLSAAA", {"label": {"en": "Thing"}})
    service.create("owl:Class", "CLSBBB", {"label": {"en": "Part"}, "subClassOf": [{"ref": "CLSAAA"}]})
    service.create(
        "owl:ObjectProperty", "PRPAAA", {"label": {"en": "has"}, "domain": [{"ref": "CLSAAA"}, {"ref": "CLSBBB"}]}
    )
    return users, project


def parsed(response, fmt: str = "ttl") -> Graph:
    assert response.status_code == 200, response.content
    return Graph().parse(data=response.content.decode(), format=FORMATS[fmt])


# --- terms, classes, properties -----------------------------------------------------------------------------------
@pytest.mark.parametrize("fmt", FORMATS)
def test_a_term_has_its_skos_statements_without_the_scheme_header(voc, fmt):
    users, _ = voc
    response = client_for("viewer", users).get(
        "/api/projects/private-vocab/resources/item/rdf", {"id": "BBBBBB", "format": fmt}
    )
    g, child = parsed(response, fmt), URIRef(VOC + "BBBBBB")
    assert (child, RDF.type, SKOS.Concept) in g and (child, SKOS.prefLabel, Literal("Child", lang="en")) in g
    assert (child, SKOS.broader, URIRef(VOC + "AAAAAA")) in g and (child, SKOS.inScheme, URIRef(VOC[:-1])) in g
    assert (child, SKOS.notation, Literal("BBBBBB")) in g
    assert not set(g.subjects(RDF.type, SKOS.ConceptScheme)) and (URIRef(VOC + "AAAAAA"), RDF.type, None) not in g
    assert response["Content-Disposition"] == f'attachment; filename="private-vocab-BBBBBB.skos.{fmt}"'


@pytest.mark.parametrize("fmt", FORMATS)
def test_a_class_and_a_property_have_their_owl_statements(onto, fmt):
    users, _ = onto
    client = client_for("viewer", users)
    url = "/api/projects/entries/resources/item/rdf"
    part = parsed(client.get(url, {"id": "CLSBBB", "format": fmt}), fmt)
    cls = URIRef(ONTO + "CLSBBB")
    assert (cls, RDF.type, OWL.Class) in part and (cls, RDFS.subClassOf, URIRef(ONTO + "CLSAAA")) in part
    assert not set(part.subjects(RDF.type, OWL.Ontology))
    prop = parsed(client.get(url, {"id": "PRPAAA", "format": fmt}), fmt)
    union = prop.value(URIRef(ONTO + "PRPAAA"), RDFS.domain)
    assert (union, RDF.type, OWL.Class) in prop and prop.value(union, OWL.unionOf) is not None


def test_a_released_term_answers_its_snapshot_row(voc):
    users, projects = voc
    project = projects["private"]
    ReleaseService(users["owner"]).create(project, "1")
    ResourceService(project, users["editor"]).update("BBBBBB", {"prefLabel": {"en": "Renamed"}})
    client = client_for("viewer", users)
    released = client.get("/api/projects/private-vocab/releases/1/resources/item/rdf", {"id": "BBBBBB"})
    expected = EntryRdfService(project).release("1", "BBBBBB", "ttl")
    assert isomorphic(parsed(released), Graph().parse(data=expected, format="turtle"))
    assert (None, SKOS.prefLabel, Literal("Child", lang="en")) in parsed(released)
    live = parsed(client.get("/api/projects/private-vocab/resources/item/rdf", {"id": "BBBBBB"}))
    assert (None, SKOS.prefLabel, Literal("Renamed", lang="en")) in live
    assert released["Content-Disposition"] == 'attachment; filename="private-vocab-1-BBBBBB.skos.ttl"'


def test_unknown_entries_and_releases_are_404(voc):
    users, projects = voc
    ReleaseService(users["owner"]).create(projects["private"], "1")
    ResourceService(projects["private"], users["editor"]).create("skos:Concept", "CCCCCC", {"prefLabel": {"en": "New"}})
    client = client_for("viewer", users)
    assert client.get("/api/projects/private-vocab/resources/item/rdf", {"id": "ZZZZZZ"}).status_code == 404
    for version in ("1", "2"):  # not released yet, or no such release
        url = f"/api/projects/private-vocab/releases/{version}/resources/item/rdf"
        assert client.get(url, {"id": "CCCCCC"}).status_code == 404


@pytest.mark.parametrize("value", ["<x>", "a b", "ab/cd", ":x", 'https://x.org/a"b', 'tag:a"b', "x" * 101])
def test_the_id_is_a_notation_or_a_kept_uri(voc, value):
    users, _ = voc
    response = client_for("viewer", users).get("/api/projects/private-vocab/resources/item/rdf", {"id": value})
    assert response.status_code == 422


@pytest.mark.parametrize("value", ["tag:example.org,2026:Painting", "javascript:alert(1)"])
def test_an_address_of_any_scheme_is_looked_up(voc, value):
    """Any `scheme:` is a full address (WP-221, Q180); an unknown one is not found, like an unknown notation."""
    users, _ = voc
    response = client_for("viewer", users).get("/api/projects/private-vocab/resources/item/rdf", {"id": value})
    assert response.status_code == 404


def test_a_kept_uri_names_the_file_by_its_last_segment():
    assert EntryRdfService.file_part("https://example.org/onto/Thing") == "Thing"
    assert EntryRdfService.file_part("https://example.org/onto#has%20part") == "has-20part"
    assert EntryRdfService.file_part("urn:x:") == "x"
    assert EntryRdfService.file_part("tag:example.org,2026:Painting") == "Painting"


def test_records_have_their_own_route(setup):
    users, _ = setup
    response = client_for("viewer", users).get("/api/projects/doc/resources/item/rdf", {"id": "AAAAAA"})
    assert response.status_code == 422 and response.json()["code"] == "export.wrong_kind"


@pytest.mark.parametrize("actor,expected", READERS)
def test_entry_permissions(voc, actor, expected):
    users, projects = voc
    ReleaseService(users["owner"]).create(projects["private"], "1")
    client = client_for(actor, users)
    for url in (
        "/api/projects/private-vocab/resources/item/rdf",
        "/api/projects/private-vocab/releases/1/resources/item/rdf",
    ):
        assert client.get(url, {"id": "AAAAAA"}).status_code == expected, url


def test_anonymous_reads_a_public_entry(world, settings):
    settings.BASE_URI = NS
    users, projects = world
    ResourceService(projects["public"], users["editor"]).create("skos:Concept", "AAAAAA", {"prefLabel": {"en": "x"}})
    response = client_for("anonymous", users).get("/api/projects/public-vocab/resources/item/rdf", {"id": "AAAAAA"})
    assert response.status_code == 200


# --- records ------------------------------------------------------------------------------------------------------
@pytest.mark.parametrize("fmt", FORMATS)
def test_a_record_live_and_as_released(setup, fmt):
    users, doc = setup
    records = RecordService(doc, users["editor"])
    record = records.create({NAME: "released"}, DOC)
    ReleaseService(users["owner"]).create(doc, "1")
    records.update(record.local_id, {NAME: "changed later"}, record.updated_at)
    client = client_for("viewer", users)
    live = parsed(client.get(f"/api/projects/doc/records/{record.local_id}/rdf", {"format": fmt}), fmt)
    assert (None, None, Literal("changed later")) in live
    response = client.get(f"/api/projects/doc/releases/1/records/{record.local_id}/rdf", {"format": fmt})
    released = parsed(response, fmt)
    assert (None, None, Literal("released")) in released and (None, None, Literal("changed later")) not in released
    assert response["Content-Disposition"] == f'attachment; filename="doc-1-{record.local_id}.{fmt}"'


def test_a_record_missing_from_the_release_is_404(setup):
    users, doc = setup
    ReleaseService(users["owner"]).create(doc, "1")
    record = RecordService(doc, users["editor"]).create({NAME: "later"}, DOC)
    response = client_for("viewer", users).get(f"/api/projects/doc/releases/1/records/{record.local_id}/rdf")
    assert response.status_code == 404


@pytest.mark.parametrize("actor,expected", READERS)
def test_record_permissions(setup, actor, expected):
    users, doc = setup
    record = RecordService(doc, users["editor"]).create({NAME: "x"}, DOC)
    ReleaseService(users["owner"]).create(doc, "1")
    client = client_for(actor, users)
    for url in (
        f"/api/projects/doc/records/{record.local_id}/rdf",
        f"/api/projects/doc/releases/1/records/{record.local_id}/rdf",
    ):
        assert client.get(url).status_code == expected, url
