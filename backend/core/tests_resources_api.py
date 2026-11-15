"""WP-011: resource API — permission matrix, API round trip from Turtle, tree ETag, registry; WP-146: type change."""

import pytest
from rdflib import Graph

from core.services.importers.skos import SkosMapper
from core.models import Project, Resource
from core.schemas.owl import OBJECT_PROPERTY
from core.services.resources import ResourceService
from core.testing import ACTORS, call, client_for, expected_view, expected_write

EDITORS = ("editor", "owner")
BASE = "/api/projects/{slug}/resources"


@pytest.fixture
def seeded(world):
    users, projects = world
    for project in projects.values():
        service = ResourceService(project)
        service.create("skos:Concept", "AAAAAA", {"prefLabel": {"de": "A"}})
        service.create("skos:Concept", "BBBBBB", {"prefLabel": {"de": "B"}, "broader": {"ref": "AAAAAA"}})
    return users, projects


READS = [BASE, BASE + "/tree", BASE + "/item?local_id=AAAAAA", BASE + "?parent=AAAAAA", BASE + "?q=A"]
WRITES = [
    ("post", BASE, {"type": "skos:Concept", "local_id": "CCCCCC", "data": {"prefLabel": {"de": "C"}}}, 201),
    ("put", BASE + "/item?local_id=BBBBBB", {"data": {"prefLabel": {"de": "B2"}}, "updated_at": None}, 200),
    ("post", BASE + "/item/deprecate?local_id=BBBBBB", {"updated_at": None}, 200),
    ("delete", BASE + "/item?local_id=BBBBBB", None, 204),
]


@pytest.mark.parametrize("visibility", ["private", "public"])
@pytest.mark.parametrize("actor", ACTORS)
@pytest.mark.parametrize("url", READS)
def test_read_matrix(seeded, actor, visibility, url):
    users, projects = seeded
    response = call(client_for(actor, users), "get", url.format(slug=projects[visibility].slug))
    assert response.status_code == expected_view(actor, visibility), response.content


@pytest.mark.parametrize("visibility", ["private", "public"])
@pytest.mark.parametrize("actor", ACTORS)
@pytest.mark.parametrize("method,url,body,success", WRITES)
def test_write_matrix(seeded, actor, visibility, method, url, body, success):
    users, projects = seeded
    if body and "updated_at" in body:  # the base version the client read (WP-111)
        body = {
            **body,
            "updated_at": Resource.objects.get(project=projects[visibility], local_id="BBBBBB").updated_at.isoformat(),
        }
    response = call(client_for(actor, users), method, url.format(slug=projects[visibility].slug), body)
    assert response.status_code == expected_write(actor, visibility, success, EDITORS), response.content


def test_round_trip_from_turtle_via_api(world):
    users, projects = world
    items = SkosMapper(Graph().parse("core/fixtures_test/mini.ttl")).map().items
    projects["public"].origin = "frozen"
    projects["public"].save()
    ResourceService(projects["public"]).bulk_create(items)
    client = client_for("anonymous", users)
    for _, local_id, data in items:
        body = call(client, "get", f"/api/projects/public-vocab/resources/item?local_id={local_id}").json()
        assert {k: v for k, v in body["data"].items()} == ResourceService.validate("skos:Concept", data)
    metal = call(
        client, "get", "/api/projects/public-vocab/resources/item?local_id=https://example.org/voc/metal"
    ).json()
    assert metal["data"]["broader"] == {"ref": "https://example.org/voc/root"}
    assert sorted(metal["data"]["altLabel"]["de"]) == ["Metallwerkstoff", "Werkmetall"]
    assert metal["data"]["source"] == ["Buch, S. 1"]
    assert "narrower" not in metal["data"]


def test_validation_errors_are_listed(seeded):
    users, _ = seeded
    response = call(
        client_for("owner", users),
        "post",
        "/api/projects/private-vocab/resources",
        {"type": "skos:Concept", "local_id": "XXXXXX", "data": {"prefLabel": {"de": "X"}, "broader": {"ref": "zz"}}},
    )
    assert response.status_code == 422
    assert response.json()["errors"] == ["broader: no resource 'zz' in this project"]


def test_tree_etag_changes_after_write(seeded):
    users, _ = seeded
    owner = client_for("owner", users)
    first = owner.get("/api/projects/private-vocab/resources/tree")
    assert first.json() == [
        {"local_id": "AAAAAA", "label": "A", "parent": None, "status": "active"},
        {"local_id": "BBBBBB", "label": "B", "parent": "AAAAAA", "status": "active"},
    ]
    etag = first.headers["ETag"]
    assert owner.get("/api/projects/private-vocab/resources/tree", HTTP_IF_NONE_MATCH=etag).status_code == 304
    read_at = owner.get("/api/projects/private-vocab/resources/item?local_id=BBBBBB").json()["updated_at"]
    call(
        owner,
        "put",
        "/api/projects/private-vocab/resources/item?local_id=BBBBBB",
        {"data": {"prefLabel": {"de": "B2"}}, "updated_at": read_at},
    )
    assert owner.get("/api/projects/private-vocab/resources/tree", HTTP_IF_NONE_MATCH=etag).status_code == 200


def test_list_filters(seeded):
    users, _ = seeded
    client = client_for("owner", users)

    def ids(query: str) -> list[str]:
        return [r["local_id"] for r in client.get(f"/api/projects/private-vocab/resources{query}").json()["items"]]

    assert ids("?parent=AAAAAA") == ["BBBBBB"]
    assert ids("?q=b") == ["BBBBBB"]
    assert ids("?type=skos:Concept&limit=1") == ["AAAAAA"]


def test_parent_filter_keeps_other_filters_and_order(seeded):
    users, projects = seeded
    service = ResourceService(projects["private"])
    service.create("skos:Concept", "DDDDDD", {"prefLabel": {"de": "D"}, "broader": {"ref": "AAAAAA"}})
    service.create("skos:Concept", "CCCCCC", {"prefLabel": {"de": "C"}, "broader": {"ref": "AAAAAA"}})
    client = client_for("owner", users)

    def ids(query: str) -> list[str]:
        return [r["local_id"] for r in client.get(f"/api/projects/private-vocab/resources{query}").json()["items"]]

    assert ids("?parent=AAAAAA") == ["BBBBBB", "CCCCCC", "DDDDDD"]
    assert ids("?parent=AAAAAA&q=c") == ["CCCCCC"]
    assert ids("?parent=AAAAAA&type=http://www.w3.org/2002/07/owl%23Class") == []


@pytest.mark.parametrize("lang", ["de%0D%0AX-Injected:%201", "not a tag", "D"])
def test_tree_rejects_invalid_language_tag(seeded, lang):
    users, _ = seeded
    response = client_for("owner", users).get(f"/api/projects/private-vocab/resources/tree?lang={lang}")
    assert response.status_code == 422


def test_delete_referenced_resource_returns_409(seeded):
    users, _ = seeded
    response = call(client_for("owner", users), "delete", "/api/projects/private-vocab/resources/item?local_id=AAAAAA")
    assert response.status_code == 409
    assert response.json()["errors"] == ["BBBBBB"]
    assert Resource.objects.filter(project__slug="private-vocab", local_id="AAAAAA").exists()


def test_registry_endpoint(db):
    from django.test import Client

    props = Client().get("/api/registry/skos:Concept").json()
    assert {"name": "prefLabel", "csv_header": "prefLabel@{lang}"}.items() <= next(
        p for p in props if p["name"] == "prefLabel"
    ).items()
    assert Client().get("/api/registry/ex:Nope").status_code == 404


@pytest.mark.parametrize("visibility", ["private", "public"])
@pytest.mark.parametrize("actor", ACTORS)
def test_type_change_matrix(world, actor, visibility):
    """WP-146: editors switch an unreleased property between value and relation; viewer 403, anonymous 401, hidden 404."""
    users, projects = world
    project = projects[visibility]
    Project.objects.filter(pk=project.pk).update(kind="ontology")
    project.refresh_from_db()
    service = ResourceService(project)
    factory = service.create("owl:Class", None, {"label": {"en": "Factory"}})
    name = service.create("owl:DatatypeProperty", None, {"label": {"en": "name"}})
    body = {
        "type": "owl:ObjectProperty",
        "data": {"label": {"en": "name"}, "range": [{"ref": factory.local_id}]},
        "updated_at": name.updated_at.isoformat(),
    }
    response = call(
        client_for(actor, users), "put", f"{BASE.format(slug=project.slug)}/item?local_id={name.local_id}", body
    )
    assert response.status_code == expected_write(actor, visibility, 200, EDITORS), response.content
    name.refresh_from_db()
    assert (name.type == OBJECT_PROPERTY) == (response.status_code == 200)


def test_type_change_of_a_class_answers_409(world):
    users, projects = world
    project = projects["public"]
    Project.objects.filter(pk=project.pk).update(kind="ontology")
    factory = ResourceService(project).create("owl:Class", None, {"label": {"en": "Factory"}})
    body = {"type": "owl:ObjectProperty", "data": factory.data, "updated_at": factory.updated_at.isoformat()}
    response = call(
        client_for("owner", users), "put", f"{BASE.format(slug=project.slug)}/item?local_id={factory.local_id}", body
    )
    assert response.status_code == 409 and response.json()["code"] == "resource.type_fixed"
