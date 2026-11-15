"""WP-117: sort and filter the resource list (`GET …/resources`), server-side."""

import pytest

from core.models import Resource, ResourceLink
from core.schemas.registry import expand
from core.schemas.skos import BROADER
from core.services.graph import MAX_DEPTH
from core.services.resources import ResourceService
from core.testing import ACTORS, call, client_for, expected_view

URL = "/api/projects/{slug}/resources"


@pytest.fixture
def concepts(world):
    users, projects = world
    for project in projects.values():
        service = ResourceService(project)
        service.create(
            "skos:Concept", "AAAAAA", {"prefLabel": {"de": "Wurzel"}, "definition": {"en": "beta", "de": "zeta"}}
        )
        service.create(
            "skos:Concept",
            "BBBBBB",
            {"prefLabel": {"de": "Ast"}, "broader": {"ref": "AAAAAA"}, "definition": {"de": "alpha"}},
        )
        service.create(
            "skos:Concept",
            "CCCCCC",
            {"prefLabel": {"de": "Blatt"}, "broader": {"ref": "BBBBBB"}, "definition": {"en": "gamma"}},
        )
        service.create("skos:Concept", "DDDDDD", {"prefLabel": {"de": "Stein"}})
    return users, projects


def page(client, query: str, slug: str = "private-vocab") -> dict:
    response = client.get(URL.format(slug=slug) + query)
    assert response.status_code == 200, response.content
    return response.json()


def ids(client, query: str, slug: str = "private-vocab") -> list[str]:
    return [r["local_id"] for r in page(client, query, slug)["items"]]


@pytest.fixture
def owner(concepts):
    users, _ = concepts
    return client_for("owner", users)


def test_default_order_is_code(owner):
    assert ids(owner, "") == ["AAAAAA", "BBBBBB", "CCCCCC", "DDDDDD"]
    assert ids(owner, "?sort=-code") == ["DDDDDD", "CCCCCC", "BBBBBB", "AAAAAA"]


def test_sort_by_language_map_prefers_lang_and_falls_back(owner):
    # en: beta (A), gamma (C); B only in German (alpha); D has none → last either way.
    assert ids(owner, "?sort=definition&lang=en") == ["BBBBBB", "AAAAAA", "CCCCCC", "DDDDDD"]
    assert ids(owner, "?sort=-definition&lang=en") == ["CCCCCC", "AAAAAA", "BBBBBB", "DDDDDD"]
    assert ids(owner, "?sort=definition&lang=de") == ["BBBBBB", "CCCCCC", "AAAAAA", "DDDDDD"]


def test_sort_by_label_and_by_reference(owner):
    assert ids(owner, "?sort=prefLabel") == ["BBBBBB", "CCCCCC", "DDDDDD", "AAAAAA"]
    assert ids(owner, "?sort=broader")[-2:] == ["AAAAAA", "DDDDDD"]  # no parent: last, tie broken by code


def test_sort_by_list_takes_first_item(concepts):
    users, projects = concepts
    service = ResourceService(projects["private"])
    service.update("AAAAAA", {"prefLabel": {"de": "Wurzel"}, "altLabel": {"de": ["zz", "aa"]}})
    service.update("DDDDDD", {"prefLabel": {"de": "Stein"}, "altLabel": {"en": ["mm"]}})
    assert ids(client_for("owner", users), "?sort=altLabel&lang=de")[:2] == ["DDDDDD", "AAAAAA"]


def test_missing(owner):
    assert ids(owner, "?missing=definition") == ["DDDDDD"]
    assert ids(owner, "?missing=broader") == ["AAAAAA", "DDDDDD"]


def test_missing_counts_empty_values(concepts):
    users, projects = concepts
    Resource.objects.filter(project=projects["private"], local_id="AAAAAA").update(
        data={"prefLabel": {"de": "Wurzel"}, "definition": {}}
    )
    assert ids(client_for("owner", users), "?missing=definition") == ["AAAAAA", "DDDDDD"]


def test_status(concepts):
    users, projects = concepts
    ResourceService(projects["private"]).deprecate("DDDDDD", None)
    owner = client_for("owner", users)
    assert ids(owner, "?status=deprecated") == ["DDDDDD"]
    assert ids(owner, "?status=active") == ["AAAAAA", "BBBBBB", "CCCCCC"]
    assert owner.get(URL.format(slug="private-vocab") + "?status=gone").status_code == 422


def test_under_returns_the_branch_without_the_entry(owner):
    assert ids(owner, "?under=AAAAAA") == ["BBBBBB", "CCCCCC"]
    assert ids(owner, "?under=CCCCCC") == []
    assert owner.get(URL.format(slug="private-vocab") + "?under=ZZZZZZ").status_code == 404


def test_under_stays_in_the_project(concepts):
    users, projects = concepts
    top = Resource.objects.get(project=projects["private"], local_id="AAAAAA")
    foreign = Resource.objects.get(project=projects["public"], local_id="DDDDDD")
    ResourceLink.objects.create(source=foreign, property=BROADER, target=top)
    assert ids(client_for("owner", users), "?under=AAAAAA") == ["BBBBBB", "CCCCCC"]


def test_under_is_capped_at_max_depth(world):
    users, projects = world
    service = ResourceService(projects["private"])
    level_id = "https://example.org/voc/L{:03}".format
    service.bulk_create(
        [("skos:Concept", level_id(0), {"prefLabel": {"de": "0"}})]
        + [
            (
                "skos:Concept",
                level_id(level),
                {"prefLabel": {"de": str(level)}, "broader": {"ref": level_id(level - 1)}},
            )
            for level in range(1, MAX_DEPTH + 6)
        ]
    )
    body = page(client_for("owner", users), f"?under={level_id(0)}&limit=500")
    assert body["count"] == MAX_DEPTH
    assert body["items"][-1]["local_id"] == level_id(MAX_DEPTH)


def test_q_matches_the_label_property_of_the_type(concepts):
    users, projects = concepts
    service = ResourceService(projects["private"])
    service.bulk_create(
        [
            ("owl:Class", "https://example.org/onto/Obj", {"label": {"en": "Physical Object"}}),
            ("owl:Class", "https://example.org/onto/Pl", {"label": {"en": "Place"}}),
        ]
    )
    owner = client_for("owner", users)
    assert ids(owner, "?type=owl:Class&q=Object") == ["https://example.org/onto/Obj"]
    assert ids(owner, "?q=Object") == []  # without a type: prefLabel
    assert ids(owner, "?q=bla") == ["CCCCCC"]


def test_q_matches_the_code(owner):
    assert ids(owner, "?q=bbb") == ["BBBBBB"]


def test_filters_combine_with_paging(owner):
    body = page(owner, "?under=AAAAAA&missing=definition&limit=1")
    assert body["count"] == 0
    body = page(owner, "?sort=-prefLabel&status=active&limit=2&offset=1")
    assert body["count"] == 4
    assert [r["local_id"] for r in body["items"]] == ["DDDDDD", "CCCCCC"]


@pytest.mark.parametrize(
    "query,code",
    [
        ("?sort=nope", "resource.unknown_property"),
        ("?sort=-narrower", "resource.unknown_property"),  # derived, not stored
        ("?missing=nope", "resource.unknown_property"),
        ("?type=ex:Nope&sort=label", "resource.unknown_type"),
        ("?type=dcterms:Agent&under=AAAAAA", "resource.no_hierarchy"),
    ],
)
def test_unknown_keys_are_coded_422(owner, query, code):
    response = owner.get(URL.format(slug="private-vocab") + query)
    assert response.status_code == 422, response.content
    assert response.json()["code"] == code


@pytest.mark.parametrize("query", ["?sort=data%27);--", "?sort=prefLabel__de", "?missing=a.b", "?lang=en%0D%0A"])
def test_raw_keys_never_reach_the_query(owner, query):
    assert owner.get(URL.format(slug="private-vocab") + query).status_code == 422


@pytest.mark.parametrize("visibility", ["private", "public"])
@pytest.mark.parametrize("actor", ACTORS)
def test_permissions(concepts, actor, visibility):
    users, projects = concepts
    query = "?sort=-definition&lang=en&missing=broader&status=active&under=AAAAAA&q=a"
    response = call(client_for(actor, users), "get", URL.format(slug=projects[visibility].slug) + query)
    assert response.status_code == expected_view(actor, visibility), response.content


def test_under_visits_each_entry_once_in_a_polyhierarchy(world):
    """Two entries per level, each below both of the level above: 2^levels paths, but only 2 × levels entries."""
    from django.db import connection

    users, projects = world
    project, levels = projects["private"], 30
    rows = [
        [
            Resource.objects.create(
                project=project, type=expand("skos:Concept"), local_id=f"L{level:02}{side}", data={}
            )
            for side in "AB"
        ]
        for level in range(levels)
    ]
    ResourceLink.objects.bulk_create(
        [
            ResourceLink(source=child, property=BROADER, target=parent)
            for upper, lower in zip(rows, rows[1:])
            for child in lower
            for parent in upper
        ]
    )
    with connection.cursor() as cursor:
        cursor.execute("SET LOCAL statement_timeout = '5s'")
    body = page(client_for("owner", users), "?under=L00A&limit=1")
    assert body["count"] == 2 * (levels - 1)
