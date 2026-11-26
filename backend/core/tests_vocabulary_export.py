"""Vocabulary export (WP-036): registry-driven SKOS writer, derived properties, deprecation, round trip through the SKOS importer,
CSV per ADR-0007 (header, `|`, formula cells), releases equal their snapshot, permissions and throttle of the download routes."""

import csv
import io

import pytest
from django.core.cache import cache
from rdflib import Graph, Literal, URIRef
from rdflib.compare import isomorphic
from rdflib.namespace import DCTERMS, OWL, SKOS

from core.models import Project, Resource
from core.services.exporters.resources import ProjectContent
from core.services.exporters.vocabulary import VocabularyExport, csv_cell, csv_value
from core.services.importers.skos import SkosMapper
from core.services.importers.vocabulary import VocabularyImportService
from core.services.releases import ReleaseService
from core.services.resources import ResourceService
from core.testing import client_for
from core.testing.vocabularies import NS

THESAURUS = "../fixtures/seeds/conservationthesaurus.ttl"
OWN = "https://example.org/own/"


@pytest.fixture(autouse=True)
def _offline(no_network):
    """Writing never fetches (ADR-0018)."""


@pytest.fixture
def voc(world, settings):
    """The private vocabulary (platform namespace) with a hierarchy, every value kind, a formula-like label and a replaced concept."""
    settings.BASE_URI = NS
    users, projects = world
    project = projects["private"]
    project.title, project.license = {"en": "Private", "de": "Privat"}, "https://creativecommons.org/licenses/by/4.0/"
    project.save()
    service = ResourceService(project, users["editor"])
    service.create(
        "skos:Concept",
        "AAAAAA",
        {
            "prefLabel": {"de": "Wurzel", "en": "Root"},
            "altLabel": {"de": ["W1", "W2"], "en": ["a|b", "c\\"]},
            "creator": ["Jane"],
        },
    )
    service.create(
        "skos:Concept",
        "BBBBBB",
        {
            "prefLabel": {"de": "=Kind", "fr": "enfant"},
            "broader": {"ref": "AAAAAA"},
            "exactMatch": [{"uri": "https://example.org/x"}],
            "seeAlso": ["https://example.org/doc"],
        },
    )
    service.create("skos:Concept", "CCCCCC", {"prefLabel": {"de": "Alt"}, "broader": {"ref": "AAAAAA"}})
    service.deprecate("CCCCCC", {"ref": "BBBBBB"})
    project.refresh_from_db()
    return users, project


def graph(project: Project) -> Graph:
    return Graph().parse(data=VocabularyExport(ProjectContent.live(project)).rdf("ttl"), format="turtle")


def rows(text: str) -> list[dict]:
    return list(csv.DictReader(io.StringIO(text)))


# --- SKOS writer ------------------------------------------------------------------------------------------------
def test_registry_fields_and_derived_properties(voc):
    _, project = voc
    g = graph(project)
    ns = "https://www.w3id.org/conserfairy/private-vocab/"
    scheme, root, child = URIRef(ns[:-1]), URIRef(ns + "AAAAAA"), URIRef(ns + "BBBBBB")
    assert (scheme, DCTERMS.title, Literal("Privat", lang="de")) in g
    assert (scheme, DCTERMS.license, URIRef("https://creativecommons.org/licenses/by/4.0/")) in g
    assert (root, SKOS.altLabel, Literal("W2", lang="de")) in g and (root, DCTERMS.creator, Literal("Jane")) in g
    assert (child, SKOS.prefLabel, Literal("=Kind", lang="de")) in g  # RDF literals are never escaped
    assert (child, SKOS.exactMatch, URIRef("https://example.org/x")) in g
    assert (child, SKOS.broader, root) in g and (root, SKOS.narrower, child) in g
    assert set(g.subjects(SKOS.topConceptOf, scheme)) == {root} and set(g.objects(scheme, SKOS.hasTopConcept)) == {root}
    assert len(set(g.subjects(SKOS.inScheme, scheme))) == 3
    assert (root, SKOS.notation, Literal("AAAAAA")) in g


def test_deprecated_and_replaced(voc):
    _, project = voc
    g = graph(project)
    old = URIRef("https://www.w3id.org/conserfairy/private-vocab/CCCCCC")
    assert (old, OWL.deprecated, Literal(True)) in g
    assert (old, DCTERMS.isReplacedBy, URIRef("https://www.w3id.org/conserfairy/private-vocab/BBBBBB")) in g


def test_own_namespace_is_kept(voc):
    _, project = voc
    Project.objects.filter(pk=project.pk).update(namespace=OWN)
    project.refresh_from_db()
    g = graph(project)
    assert (URIRef(OWN + "AAAAAA"), SKOS.inScheme, URIRef(OWN[:-1])) in g
    assert not any("w3id.org/conserfairy" in str(s) for s in g.subjects())


def test_round_trip_through_the_skos_importer(voc):
    _, project = voc
    mapped = SkosMapper(graph(project)).map()
    ns = "https://www.w3id.org/conserfairy/private-vocab/"
    by_id = {local_id: data for _, local_id, data in mapped.items}
    for resource in Resource.objects.filter(project=project):
        data = by_id[ns + resource.local_id]
        assert data.pop("notation") == resource.local_id
        if "broader" in data:
            data["broader"] = {"ref": data["broader"]["ref"].removeprefix(ns)}
        assert data == resource.data
    assert mapped.deprecations == {ns + "CCCCCC": {"ref": ns + "BBBBBB"}}
    assert mapped.header["title"] == {"en": "Private", "de": "Privat"} and mapped.detected_namespace == ns


def test_seeded_thesaurus_reimports_to_the_same_concepts(world):
    """Acceptance: the thesaurus downloads as Turtle; importing that file as a new frozen vocabulary gives the same concepts,
    labels and hierarchy."""
    with open(THESAURUS, "rb") as f:
        source, _ = VocabularyImportService().run(f.read(), "thesaurus.ttl", "thes", "frozen")
    exported = VocabularyExport(ProjectContent.live(source)).rdf("ttl").encode()
    again, report = VocabularyImportService().run(exported, "thes.ttl", "thes-again", "frozen")

    def content(project):
        return {r.local_id: (r.data, r.status, r.replaced_by) for r in Resource.objects.filter(project=project)}

    assert report["concepts"] >= 1000 and content(again) == content(source)


# --- CSV ----------------------------------------------------------------------------------------------------------
def test_csv_header_values_and_formula_cells(voc):
    _, project = voc
    text = VocabularyExport(ProjectContent.live(project)).csv()
    header = text.splitlines()[0].split(",")
    assert header[:3] == ["notation", "prefLabel@de", "prefLabel@en"] and header[3] == "prefLabel@fr"
    assert header.index("broader") > header.index("prefLabel@fr") and header[-2:] == ["deprecated", "isReplacedBy"]
    by_notation = {row["notation"]: row for row in rows(text)}
    assert by_notation["AAAAAA"]["altLabel@de"] == "W1|W2" and by_notation["AAAAAA"]["broader"] == ""
    assert by_notation["AAAAAA"]["altLabel@en"] == "a\\|b|c\\\\"  # Q164: only a bare `|` separates values
    child = by_notation["BBBBBB"]
    assert (
        child["prefLabel@de"] == "'=Kind"
        and child["broader"] == "AAAAAA"
        and child["exactMatch"] == "https://example.org/x"
    )
    assert by_notation["CCCCCC"]["deprecated"] == "true" and by_notation["CCCCCC"]["isReplacedBy"] == "BBBBBB"


def test_csv_header_of_the_thesaurus(world):
    """Acceptance (ADR-0007): `notation,prefLabel@de,prefLabel@en,…,broader,…`; broader holds the parent's notation."""
    with open(THESAURUS, "rb") as f:
        project, _ = VocabularyImportService().run(f.read(), "thesaurus.ttl", "thes", "frozen")
    text = VocabularyExport(ProjectContent.live(project)).csv()
    assert text.startswith("notation,prefLabel@de,prefLabel@en,")
    table = rows(text)
    notations = {row["notation"] for row in table}
    assert all(row["broader"] in notations for row in table if row["broader"])


@pytest.mark.parametrize(
    "text,expected", [("=1+1", "'=1+1"), ("+a", "'+a"), ("-a", "'-a"), ("@a", "'@a"), ("a=b", "a=b")]
)
def test_csv_cell(text, expected):
    assert csv_cell(text) == expected


@pytest.mark.parametrize("text,expected", [("a|b", "a\\|b"), ("a\\", "a\\\\"), ("a\\|b", "a\\\\\\|b"), ("ab", "ab")])
def test_csv_value_escapes_separator_and_backslash(text, expected):
    assert csv_value(text) == expected


# --- releases and API ----------------------------------------------------------------------------------------------
def test_release_equals_the_snapshot(voc):
    users, project = voc
    before = graph(project)
    ReleaseService(users["owner"]).create(project, "1")
    ResourceService(project, users["editor"]).update("AAAAAA", {"prefLabel": {"de": "Neu"}}, base=None)
    release = ReleaseService.get(project, "1")
    released = Graph().parse(data=VocabularyExport(ProjectContent.of_release(release)).rdf("ttl"), format="turtle")
    scheme = URIRef("https://www.w3id.org/conserfairy/private-vocab")
    assert (scheme, OWL.versionInfo, Literal("1")) in released
    assert (scheme, OWL.versionIRI, URIRef(str(scheme) + "/version/1")) in released
    released.remove((scheme, OWL.versionInfo, None))
    released.remove((scheme, OWL.versionIRI, None))
    assert isomorphic(released, before)


READERS = [("anonymous", 404), ("other", 404), ("viewer", 200), ("owner", 200)]
URLS = ["/api/projects/private-vocab/rdf", "/api/projects/private-vocab/releases/1/rdf?format=csv"]


@pytest.mark.parametrize("actor,expected", READERS)
def test_api_permissions(voc, actor, expected):
    users, project = voc
    ReleaseService(users["owner"]).create(project, "1")
    client = client_for(actor, users)
    for url in [*URLS, "/api/projects/private-vocab/rdf?format=jsonld"]:
        assert client.get(url).status_code == expected, url


def test_api_downloads(voc):
    users, project = voc
    ReleaseService(users["owner"]).create(project, "1")
    client = client_for("viewer", users)
    response = client.get("/api/projects/private-vocab/rdf")
    assert response["Content-Type"].startswith("text/turtle")
    assert response["Content-Disposition"] == 'attachment; filename="private-vocab.skos.ttl"'
    assert client.get("/api/projects/private-vocab/rdf?format=jsonld")["Content-Type"].startswith("application/ld+json")
    csv_response = client.get("/api/projects/private-vocab/releases/1/rdf?format=csv")
    assert csv_response["Content-Disposition"] == 'attachment; filename="private-vocab-1.skos.csv"'
    assert csv_response.content.decode().startswith("notation,prefLabel@de")
    assert client.get("/api/projects/private-vocab/releases/9/rdf").status_code == 404
    assert client.get("/api/projects/private-vocab/rdf?format=xml").status_code == 422


def test_formats_of_other_kinds_answer_wrong_kind(world):
    users, _ = world
    Project.objects.create(slug="prof", kind="profile", title={"en": "p"}, visibility="public")
    response = client_for("anonymous", users).get("/api/projects/prof/rdf?format=csv")
    assert response.status_code == 422 and response.json()["code"] == "export.wrong_kind"
    assert response.json()["params"] == {"kind": "profile", "format": "csv"}


def test_anonymous_on_public_is_allowed_cached_and_throttled(world, settings):
    settings.BASE_URI = NS
    users, projects = world
    ResourceService(projects["public"]).create("skos:Concept", "AAAAAA", {"prefLabel": {"de": "x"}})
    cache.clear()
    anonymous = client_for("anonymous", users)
    first = anonymous.get("/api/projects/public-vocab/rdf")
    assert first.status_code == 200 and b"AAAAAA" in first.content
    ResourceService(projects["public"]).create("skos:Concept", "BBBBBB", {"prefLabel": {"de": "y"}})
    assert b"BBBBBB" in anonymous.get("/api/projects/public-vocab/rdf").content  # a write changes the key
    statuses = [anonymous.get("/api/projects/public-vocab/rdf?format=csv").status_code for _ in range(30)]
    assert statuses[-1] == 429
    assert (
        client_for("viewer", users).get("/api/projects/public-vocab/rdf").status_code == 200
    )  # signed in: not throttled


@pytest.mark.parametrize(("codes", "expected"), [("file", "a-1"), ("conserfairy", None)])
def test_a_moved_entry_exports_its_kept_code_and_its_minted_address(world, codes, expected):
    """WP-225 (Q183): the address uses the minted notation, `skos:notation` the file's code unless conserFAIRy codes were chosen."""
    content = f"""@prefix skos: <http://www.w3.org/2004/02/skos/core#> . @prefix dcterms: <http://purl.org/dc/terms/> .
    <{OWN[:-1]}> a skos:ConceptScheme ; dcterms:title "O"@en ; dcterms:license <https://creativecommons.org/licenses/by/4.0/> .
    <{OWN}a> a skos:Concept ; skos:prefLabel "A"@en ; skos:notation "a-1" ."""
    project, _ = VocabularyImportService(world[0]["other"]).run(
        content.encode(), "o.ttl", "moved", "continued", addresses="conserfairy", codes=codes
    )
    entry = project.resources.get()
    g = graph(project)
    subject = next(g.subjects(SKOS.exactMatch, URIRef(OWN + "a")))
    assert str(subject).endswith("/moved/" + entry.local_id)
    assert set(g.objects(subject, SKOS.notation)) == {Literal(expected or entry.local_id)}
    assert rows(VocabularyExport(ProjectContent.live(project)).csv())[0]["notation"] == (expected or entry.local_id)
