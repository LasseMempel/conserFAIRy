"""WP-159: the classes and properties of a release with their parents ("Based on"), and who may read them."""

import pytest

from core.models import Project
from core.services.importers.ontology import OntologyImportService
from core.testing import client_for

EX = "https://example.org/base/"
CRM = "http://www.cidoc-crm.org/cidoc-crm/"
ONTOLOGY = f"""@prefix owl: <http://www.w3.org/2002/07/owl#> . @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix dcterms: <http://purl.org/dc/terms/> . @prefix ex: <{EX}> . @prefix crm: <{CRM}> .
<https://example.org/base> a owl:Ontology ; dcterms:title "Base"@en ; owl:versionInfo "1.0" .
ex:Sampling a owl:Class ; rdfs:label "Sampling"@en ; rdfs:subClassOf crm:E7_Activity .
ex:Probe a owl:Class ; rdfs:label "Probe"@en ; rdfs:subClassOf ex:Sampling, crm:E19_Physical_Object .
ex:Old a owl:Class ; rdfs:label "Old"@en ; owl:deprecated true .
ex:sampled a owl:ObjectProperty ; rdfs:label "sampled"@en ; rdfs:subPropertyOf crm:P11_had_participant .
ex:sampledFrom a owl:ObjectProperty ; rdfs:label "sampled from"@en ; rdfs:subPropertyOf ex:sampled .
ex:note a owl:DatatypeProperty ; rdfs:label "note"@en ; rdfs:comment "A remark"@en .
"""
CLASSES = "/api/projects/base/releases/1.0/classes"
PROPERTIES = "/api/projects/base/releases/1.0/properties"


@pytest.fixture(autouse=True)
def _offline(no_network):
    """Parsers never fetch (ADR-0018)."""


@pytest.fixture
def users(world):
    """A public data model `base` (release 1.0) whose classes and properties are based on CRM ones and on each other."""
    users, _ = world
    OntologyImportService(users["owner"]).run(ONTOLOGY.encode(), "b.ttl", "base", "frozen", visibility="public")
    return users


def test_classes_carry_their_parents_inside_and_outside_the_release(users):
    classes = {c["uri"]: sorted(c["parents"]) for c in client_for("anonymous", users).get(CLASSES).json()}
    assert classes == {
        EX + "Probe": [CRM + "E19_Physical_Object", EX + "Sampling"],
        EX + "Sampling": [CRM + "E7_Activity"],
    }  # deprecated classes are left out


def test_properties_by_label_with_superproperties_and_definitions(users):
    properties = client_for("anonymous", users).get(PROPERTIES).json()
    assert [(p["uri"], p["parents"]) for p in properties] == [
        (EX + "note", []),
        (EX + "sampled", [CRM + "P11_had_participant"]),
        (EX + "sampledFrom", [EX + "sampled"]),
    ]
    assert properties[0]["definition"] == {"en": "A remark"}  # the first comment when there is no definition


@pytest.mark.parametrize("url", [CLASSES, PROPERTIES])
def test_readers_only(users, url):
    Project.objects.filter(slug="base").update(visibility="private")
    assert client_for("owner", users).get(url).status_code == 200
    assert client_for("other", users).get(url).status_code == 404
    assert client_for("anonymous", users).get(url).status_code == 404


def test_unknown_release(users):
    assert client_for("owner", users).get("/api/projects/base/releases/9.9/properties").status_code == 404
