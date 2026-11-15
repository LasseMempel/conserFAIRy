"""WP-021: hierarchy trees by type (concepts, classes, properties) through GET …/resources/tree?type=."""

import pytest
from django.test import Client

from core.models import Project
from core.services.resources import ResourceService

CRM = "http://www.cidoc-crm.org/cidoc-crm/"
TREE = "/api/projects/onto/resources/tree"


@pytest.fixture
def ontology(db):
    project = Project.objects.create(slug="onto", kind="ontology", title={"en": "Onto"}, visibility="public")
    service = ResourceService(project)
    service.create("owl:Class", "AAAAAA", {"label": {"en": "Thing"}, "subClassOf": [{"uri": CRM + "E1_CRM_Entity"}]})
    service.create(
        "owl:Class", "BBBBBB", {"label": {"de": "Objekt", "en": "Object"}, "subClassOf": [{"ref": "AAAAAA"}]}
    )
    service.create("owl:Class", "CCCCCC", {"label": {"en": "Other"}})
    service.create(
        "owl:Class", "DDDDDD", {"label": {"en": "Both"}, "subClassOf": [{"ref": "BBBBBB"}, {"ref": "CCCCCC"}]}
    )
    service.create("owl:ObjectProperty", "PPPPPP", {"label": {"en": "has part"}})
    service.create(
        "owl:ObjectProperty", "QQQQQQ", {"label": {"en": "has component"}, "subPropertyOf": [{"ref": "PPPPPP"}]}
    )
    return project


def nodes(response) -> list[tuple]:
    assert response.status_code == 200, response.content
    return [(n["local_id"], n["label"], n["parent"]) for n in response.json()]


def test_class_tree_uses_subclassof_and_rdfs_labels(ontology):
    assert nodes(Client().get(TREE + "?type=owl:Class&lang=en")) == [
        ("AAAAAA", "Thing", None),  # its parent is outside the project
        ("BBBBBB", "Object", "AAAAAA"),
        ("CCCCCC", "Other", None),
        ("DDDDDD", "Both", "BBBBBB"),  # one row per parent inside the project
        ("DDDDDD", "Both", "CCCCCC"),
    ]


def test_property_tree_and_full_iri_type(ontology):
    expected = [("PPPPPP", "has part", None), ("QQQQQQ", "has component", "PPPPPP")]
    assert nodes(Client().get(TREE + "?type=owl:ObjectProperty")) == expected
    assert nodes(Client().get(TREE, {"type": "http://www.w3.org/2002/07/owl#ObjectProperty"})) == expected


def test_concept_tree_is_the_default(ontology):
    assert nodes(Client().get(TREE)) == []


def test_status_is_included(ontology):
    ResourceService(ontology).deprecate("CCCCCC")
    statuses = {n["local_id"]: n["status"] for n in Client().get(TREE + "?type=owl:Class").json()}
    assert statuses["CCCCCC"] == "deprecated" and statuses["AAAAAA"] == "active"


@pytest.mark.parametrize("type_", ["owl:Ontology", "skos:ConceptScheme", "ex:Nothing", "http://example.org/x"])
def test_types_without_hierarchy_are_rejected(ontology, type_):
    response = Client().get(TREE, {"type": type_})
    assert response.status_code == 422, response.content


def test_etag_differs_per_type(ontology):
    client = Client()
    classes = client.get(TREE + "?type=owl:Class")
    properties = client.get(TREE + "?type=owl:ObjectProperty")
    assert classes.headers["ETag"] != properties.headers["ETag"]
    assert client.get(TREE + "?type=owl:Class", HTTP_IF_NONE_MATCH=classes.headers["ETag"]).status_code == 304
    assert client.get(TREE + "?type=owl:ObjectProperty", HTTP_IF_NONE_MATCH=classes.headers["ETag"]).status_code == 200


def test_private_ontology_tree_is_hidden(ontology):
    ontology.visibility = "private"
    ontology.save()
    assert Client().get(TREE + "?type=owl:Class").status_code == 404
    assert Client().get(TREE + "?type=ex:Nothing").status_code == 404
