"""Ontology export (WP-179): header with `owl:imports <version IRI>` (D3), own elements with every stored field (D2), union lists,
inverses written once, deprecation, taken-in foreign elements as bare declarations (D4); round trip through the OWL importer on a
small ontology and on the KuR seed; CRM as RDF/XML; releases equal their snapshot; permissions and formats of the download routes."""

import pytest
from django.core.management import call_command
from rdflib import RDF, Graph, Literal, URIRef
from rdflib.compare import isomorphic
from rdflib.namespace import OWL

from core.models import Membership, Project, Release, Resource
from core.services.exporters.ontology import OntologyExport
from core.services.exporters.resources import BuiltOn, ProjectContent
from core.services.importers.ontology import OntologyImportService
from core.services.importers.owl import OwlMapper
from core.services.ontology_reuse import OntologyReuseService
from core.services.projects import ProjectService
from core.services.releases import ReleaseService
from core.services.resources import ResourceService
from core.testing import client_for
from core.testing.profiles import platform_ontology
from core.testing.vocabularies import NS

KUR = "../fixtures/seeds/kur-ontologie.ttl"
MINE = NS + "mine/"
FORMATS = {"ttl": "turtle", "jsonld": "json-ld", "xml": "xml"}


@pytest.fixture(autouse=True)
def _offline(no_network):
    """Writing never fetches (ADR-0018)."""


@pytest.fixture
def mine(world, settings):
    """A private platform ontology `mine` built on release 1 of the public `base` (class A taken in), with a union domain, an
    inverse pair, an equivalence and a replaced class."""
    settings.BASE_URI = NS
    users, _ = world
    _, (taken, other) = platform_ontology(users["owner"], slug="base")
    project = ProjectService(users["owner"]).create(
        {
            "slug": "mine",
            "kind": "ontology",
            "title": {"en": "Mine", "de": "Meins"},
            "visibility": "private",
            "builds_on": [{"project": "base", "version": "1"}],
        }
    )
    project.license = "https://creativecommons.org/licenses/by/4.0/"
    project.save()
    for role in ("viewer", "editor"):
        Membership.objects.create(project=project, user=users[role], role=role)
    reuse = OntologyReuseService(project, users["editor"])
    reuse.add_elements(reuse.release("base", "1"), [taken])
    service = ResourceService(project, users["editor"])
    service.create("owl:Class", "CLSAAA", {"label": {"en": "Thing"}, "subClassOf": [{"ref": taken}]})
    service.create("owl:Class", "CLSBBB", {"label": {"de": "Teil"}, "equivalentClass": [{"uri": other}]})
    service.create("owl:Class", "CLSCCC", {"label": {"en": "Old"}})
    service.deprecate("CLSCCC", {"ref": "CLSAAA"})
    service.create(
        "owl:ObjectProperty",
        "PRPAAA",
        {"label": {"en": "has part"}, "domain": [{"ref": "CLSAAA"}, {"ref": taken}], "range": [{"ref": "CLSBBB"}]},
    )
    service.create(
        "owl:ObjectProperty",
        "PRPBBB",
        {"label": {"en": "is part of"}, "domain": [{"ref": "CLSBBB"}], "inverseOf": {"ref": "PRPAAA"}},
    )
    service.create("owl:DatatypeProperty", "PRPCCC", {"label": {"en": "note"}, "range": [{"uri": str(XSD_STRING)}]})
    project.refresh_from_db()
    return users, project, taken


XSD_STRING = URIRef("http://www.w3.org/2001/XMLSchema#string")


def exported(content: ProjectContent, fmt: str = "ttl") -> Graph:
    return Graph().parse(data=OntologyExport(content).body(fmt), format=FORMATS[fmt])


def full(namespace: str, data: dict) -> dict:
    """Stored references `{ref: local id}` as the importer reads them back (`{ref: full URI}`)."""

    def one(value):
        if isinstance(value, dict) and "ref" in value:
            return {"ref": ReleaseService.uri_in(namespace, value["ref"])}
        return [one(v) for v in value] if isinstance(value, list) else value

    return {name: one(value) for name, value in data.items()}


def assert_round_trip(project: Project, content: ProjectContent) -> dict:
    """Own elements come back with the same type and data, foreign ones as elements without data; nothing is ignored."""
    mapped = OwlMapper(exported(content)).map()
    back = {uri: (type_iri, data) for type_iri, uri, data in mapped.items}
    for row in content.rows:
        uri = ReleaseService.uri_in(content.namespace, row["local_id"])
        own = content.fields["origin"] == "frozen" or uri.startswith(content.namespace)
        assert back.pop(uri) == (row["type"], full(content.namespace, row["data"]) if own else {}), uri
    assert back == {}
    assert mapped.report["ignored_axioms"] == {} and mapped.report["unknown_predicates"] == {}
    return mapped


# --- writer -------------------------------------------------------------------------------------------------------
def test_round_trip_of_every_construct(mine):
    _, project, taken = mine
    mapped = assert_round_trip(project, ProjectContent.live(project))
    assert mapped.deprecations == {MINE + "CLSCCC": {"ref": MINE + "CLSAAA"}}
    assert mapped.header["title"] == {"en": "Mine", "de": "Meins"} and mapped.detected_namespace == MINE
    assert mapped.report["union_domains"] == 1


def test_union_inverse_once_and_bare_foreign_declaration(mine):
    _, project, taken = mine
    g = exported(ProjectContent.live(project))
    domain = g.value(URIRef(MINE + "PRPAAA"), URIRef("http://www.w3.org/2000/01/rdf-schema#domain"))
    assert set(g.items(g.value(domain, OWL.unionOf))) == {URIRef(MINE + "CLSAAA"), URIRef(taken)}
    assert list(g.subject_objects(OWL.inverseOf)) == [(URIRef(MINE + "PRPBBB"), URIRef(MINE + "PRPAAA"))]
    assert set(g.predicate_objects(URIRef(taken))) == {(RDF.type, OWL.Class)}  # D4: defined at its source


def test_header_pins_the_built_on_release(mine):
    users, project, _ = mine
    ReleaseService(users["owner"]).create(project, "2.0")
    release = ReleaseService.get(project, "2.0")
    g = exported(ProjectContent.of_release(release, BuiltOn(users["viewer"]).of_release(release)))
    ontology = URIRef(MINE[:-1])
    assert (ontology, OWL.versionInfo, Literal("2.0")) in g
    assert (ontology, OWL.versionIRI, URIRef(MINE + "version/2.0")) in g
    assert list(g.objects(ontology, OWL.imports)) == [URIRef(NS + "base/version/1")]
    mapped = OwlMapper(g).map()
    assert mapped.imports == [NS + "base/version/1"] and mapped.version == "2.0"


def test_built_on_releases_are_cited_only_when_readable(mine):
    users, project, _ = mine
    Project.objects.filter(slug="base").update(visibility="private")
    assert BuiltOn(users["viewer"]).live(project) == ()
    assert BuiltOn(users["superuser"]).live(project) == (NS + "base/version/1",)


def test_a_foreign_release_without_version_iri_is_cited_by_its_conserfairy_one(mine):
    users, project, _ = mine
    Release.objects.filter(project__slug="base").update(version_iri=None)
    Project.objects.filter(slug="base").update(namespace="https://example.org/base/")
    assert BuiltOn(users["viewer"]).live(project) == (NS + "base/version/1",)


@pytest.mark.parametrize("fmt", ["ttl", "jsonld", "xml"])
def test_every_format_parses_to_the_same_graph(mine, fmt):
    _, project, _ = mine
    assert isomorphic(exported(ProjectContent.live(project), fmt), exported(ProjectContent.live(project)))


def test_release_equals_the_snapshot(mine):
    users, project, _ = mine
    before = exported(ProjectContent.live(project))
    ReleaseService(users["owner"]).create(project, "1")
    ResourceService(project, users["editor"]).update("CLSAAA", {"label": {"en": "Changed"}}, base=None)
    released = exported(ProjectContent.of_release(ReleaseService.get(project, "1")))
    ontology = URIRef(MINE[:-1])
    released.remove((ontology, OWL.versionInfo, None))
    released.remove((ontology, OWL.versionIRI, None))
    assert isomorphic(released, before)


# --- seeds --------------------------------------------------------------------------------------------------------
def test_kur_seed_round_trips(world):
    """Acceptance: the KuR data model downloads as Turtle and reads back to the same classes, properties, unions and inverses."""
    call_command("seed_ontology", KUR, slug="kur")
    project = Project.objects.get(slug="kur")
    content = ProjectContent.of_release(ReleaseService.latest(project))
    mapped = assert_round_trip(project, content)
    assert mapped.report["classes"] >= 10 and mapped.report["union_domains"] >= 1
    again, report = OntologyImportService().run(
        OntologyExport(content).body("ttl").encode(), "k.ttl", "kur-again", "frozen"
    )

    def stored(p):
        return {r.local_id: (r.type, r.data, r.status, r.replaced_by) for r in Resource.objects.filter(project=p)}

    assert stored(again) == stored(project) and report["ignored_axioms"] == {}
    assert again.title == project.title and again.license == project.license


def test_seeded_crm_exports_as_rdf_xml(world):
    call_command("seed_cidoc")
    crm = Project.objects.get(uri="http://www.cidoc-crm.org/cidoc-crm/")
    release = ReleaseService.latest(crm)
    g = exported(ProjectContent.of_release(release), "xml")
    assert (URIRef(release.version_iri), None, None) not in g  # an object, never a subject
    assert (
        len(set(g.subjects(RDF.type, OWL.Class))) == Resource.objects.filter(project=crm, type=str(OWL.Class)).count()
    )
    mapped = OwlMapper(g).map()
    assert mapped.version == release.version and mapped.header.get("versionInfo")


# --- API ----------------------------------------------------------------------------------------------------------
READERS = [("anonymous", 404), ("other", 404), ("viewer", 200), ("owner", 200)]


@pytest.mark.parametrize("actor,expected", READERS)
def test_api_permissions(mine, actor, expected):
    users, project, _ = mine
    ReleaseService(users["owner"]).create(project, "1")
    client = client_for(actor, users)
    for url in ["/api/projects/mine/rdf", "/api/projects/mine/releases/1/rdf?format=xml"]:
        assert client.get(url).status_code == expected, url


def test_api_anonymous_on_public_ontology(mine):
    users, _, _ = mine
    response = client_for("anonymous", users).get("/api/projects/base/releases/1/rdf?format=jsonld")
    assert response.status_code == 200 and response["Content-Type"].startswith("application/ld+json")


def test_api_downloads_and_formats(mine):
    users, project, _ = mine
    ReleaseService(users["owner"]).create(project, "1")
    client = client_for("viewer", users)
    response = client.get("/api/projects/mine/releases/1/rdf?format=xml")
    assert response["Content-Type"].startswith("application/rdf+xml")
    assert response["Content-Disposition"] == 'attachment; filename="mine-1.owl.rdf"'
    assert client.get("/api/projects/mine/rdf")["Content-Disposition"] == 'attachment; filename="mine.owl.ttl"'
    wrong = client.get("/api/projects/mine/rdf?format=csv")
    assert wrong.status_code == 422 and wrong.json()["code"] == "export.wrong_kind"
    assert wrong.json()["params"] == {"kind": "ontology", "format": "csv"}


def test_user_text_is_escaped_in_rdf_xml(mine):
    """Review focus (ADR-0018): rdflib writes the XML; markup in a label stays a literal."""
    users, project, _ = mine
    text = '</rdfs:label><x a="1">&amp; "x"'
    ResourceService(project, users["editor"]).create("owl:Class", "CLSDDD", {"label": {"en": text}})
    g = exported(ProjectContent.live(project), "xml")
    assert g.value(URIRef(MINE + "CLSDDD"), URIRef("http://www.w3.org/2000/01/rdf-schema#label")) == Literal(
        text, lang="en"
    )
