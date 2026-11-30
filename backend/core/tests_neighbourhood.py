"""WP-042, WP-234: the neighbourhood of any entry or a whole project — rings over every `ResourceLink` row in both directions,
outer nodes, cap, visibility."""

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext

from core.models import Membership, Project, Release, Resource, ResourceLink
from core.permissions import ProjectPermissions
from core.schemas.skos import BROADER
from core.services.graph import MAX_DEPTH, GraphService
from core.services.identifiers import UriBuilder
from core.services.importers.ontology import OntologyImportService
from core.services.neighbourhood import NeighbourhoodService
from core.services.profile_schema import LINK_KEYS
from core.services.profiles import ProfileService
from core.services.projects import ProjectService
from core.services.records import RecordService
from core.services.releases import ReleaseService
from core.testing import client_for
from core.testing.profiles import EX
from core.testing.records import field, step

RDFS_LABEL = "http://www.w3.org/2000/01/rdf-schema#label"
SAME_AS, SEE_ALSO = LINK_KEYS["sameAs"], LINK_KEYS["seeAlso"]
OBJ, MATERIAL, TERM = EX + "Obj", EX + "material", "https://example.org/voc/a"
WEB = "https://example.org/web/thing"
ONTOLOGY = """@prefix owl: <http://www.w3.org/2002/07/owl#> . @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix dcterms: <http://purl.org/dc/terms/> . @prefix ex: <https://example.org/onto/> .
<https://example.org/onto> a owl:Ontology ; dcterms:title "Things"@en ; owl:versionInfo "1.0" .
ex:Obj a owl:Class ; rdfs:label "Object"@en .
ex:material a owl:ObjectProperty ; rdfs:label "material"@en .
"""
OBJECT_FORM = {
    "class": OBJ,
    "fields": [
        field([step(RDFS_LABEL)], "text", "text", "Name", 10),
        field([step(MATERIAL)], "concept", "picker", "Material", 30, repeat_at=0),
    ],
    "groups": [],
}


@pytest.fixture(autouse=True)
def _offline(no_network):
    """Parsers never fetch (ADR-0018)."""


def documentation(user, slug: str, visibility: str) -> Project:
    project = ProjectService(user).create(
        {"slug": slug, "kind": "documentation", "title": {"en": slug}, "visibility": visibility}
    )
    ProfileService(user).pin(project, "forms", "1")
    project.refresh_from_db()
    return project


def records(project: Project, user) -> RecordService:
    project.refresh_from_db()
    return RecordService(project, user)


@pytest.fixture
def museum(voc):
    """Public documentation project `d`: the vase links to the private term `a` of `voc` and to a web address, the jar links to
    the vase, the lid to the jar, a deprecated record to the vase. Private project `p` (owner only) holds the bowl, which links to
    the vase and to the term."""
    users, _ = voc
    owner = users["owner"]
    onto, _ = OntologyImportService(owner).run(ONTOLOGY.encode(), "o.ttl", "things", "frozen", visibility="public")
    prof = ProjectService(owner).create(
        {"slug": "forms", "kind": "profile", "title": {"en": "forms"}, "visibility": "public"}
    )
    ProfileService(owner).create(prof, Release.objects.filter(project=onto).last(), [OBJECT_FORM])
    ReleaseService(owner).create(prof, "1")
    d, p = documentation(owner, "d", "public"), documentation(owner, "p", "private")
    Membership.objects.create(project=d, user=users["editor"], role="editor")
    service = records(d, owner)
    vase = service.create({"label": "Vase", "material": [{"uri": TERM}], "sameAs": [{"uri": WEB}]}, OBJ)
    jar = service.create({"label": "Jar", "seeAlso": [{"ref": vase.local_id}]}, OBJ)
    lid = service.create({"label": "Lid", "seeAlso": [{"ref": jar.local_id}]}, OBJ)
    old = service.create({"label": "Old", "seeAlso": [{"ref": vase.local_id}]}, OBJ)
    service.deprecate(old.local_id, None, old.updated_at)
    bowl = records(p, owner).create(
        {"label": "Bowl", "material": [{"uri": TERM}], "sameAs": [{"uri": UriBuilder().resource_uri(vase)}]}, OBJ
    )
    return users, {"d": d, "p": p}, {"vase": vase, "jar": jar, "lid": lid, "old": old, "bowl": bowl}


def graph(users, actor: str, slug: str, local_id: str | None, depth: int = 1):
    query = {"depth": depth} | ({"id": local_id} if local_id else {})
    return client_for(actor, users).get(f"/api/projects/{slug}/graph", query)


def nodes(body: dict) -> dict:
    return {node["id"]: node for node in body["nodes"]}


def lines(body: dict) -> set:
    return {(line["source"], line["target"], line["property"], line["inverse"]) for line in body["lines"]}


class TestRings:
    def test_depth_one_holds_what_the_record_links_to_and_what_links_to_it(self, museum):
        users, _, made = museum
        vase, jar = made["vase"], made["jar"]
        response = graph(users, "owner", "d", vase.local_id)
        assert response.status_code == 200
        body = response.json()
        found = nodes(body)
        assert body["start"] == vase.local_id and body["nodes"][0]["id"] == vase.local_id
        assert found[jar.local_id] == {
            "id": jar.local_id,
            "name": "Jar",
            "kind": "record",
            "outside": False,
            "slug": None,
            "local_id": None,
        }
        assert found[TERM] == {
            "id": TERM,
            "name": "A",
            "kind": "term",
            "outside": True,
            "slug": "voc",
            "local_id": TERM,
        }
        assert found[WEB] == {
            "id": WEB,
            "name": None,
            "kind": "address",
            "outside": True,
            "slug": None,
            "local_id": None,
        }
        bowl_uri = UriBuilder().resource_uri(made["bowl"])
        assert found[bowl_uri]["kind"] == "record" and found[bowl_uri]["slug"] == "p"  # where-used from another project
        assert made["lid"].local_id not in found and made["old"].local_id not in found  # depth 1; deprecated left out
        assert lines(body) == {
            (jar.local_id, vase.local_id, SEE_ALSO, False),
            (vase.local_id, TERM, MATERIAL, False),
            (vase.local_id, WEB, SAME_AS, False),
            (bowl_uri, vase.local_id, SAME_AS, False),
        }
        by_property = {line["property"]: line for line in body["lines"]}
        assert by_property[SEE_ALSO]["name"] == "seeAlso"
        assert by_property[MATERIAL]["label"] == {"en": "material"}
        assert body["truncated"] is False

    def test_depth_two_expands_own_entries_only(self, museum):
        users, _, made = museum
        body = graph(users, "owner", "d", made["vase"].local_id, depth=2).json()
        found = nodes(body)
        assert found[made["lid"].local_id]["name"] == "Lid"
        assert (made["lid"].local_id, made["jar"].local_id, SEE_ALSO, False) in lines(body)
        # the bowl and the term are outer: the bowl's own link to the term is not drawn
        assert (UriBuilder().resource_uri(made["bowl"]), TERM, MATERIAL, False) not in lines(body)
        assert graph(users, "owner", "d", made["vase"].local_id, depth=MAX_DEPTH + 1).status_code == 422
        assert graph(users, "owner", "d", made["vase"].local_id, depth=0).status_code == 422

    def test_the_cap_keeps_the_nearest_own_entries_first(self, museum):
        users, _, made = museum
        visible = ProjectPermissions.visible_projects(users["owner"])
        found = GraphService.neighbourhood([made["vase"]], visible, depth=2, cap=2)
        assert list(found.nodes) == [made["vase"].local_id, made["jar"].local_id]
        assert found.truncated is True
        assert set(found.lines) == {(made["jar"].local_id, made["vase"].local_id, SEE_ALSO)}

    def test_an_inverse_row_is_one_line_in_statement_direction(self, museum):
        users, _, made = museum
        vase, lid = made["vase"], made["lid"]
        prop = EX + "partOf"
        ResourceLink.objects.create(source=lid, target=vase, property=prop, inverse=True)
        visible = ProjectPermissions.visible_projects(users["owner"])
        assert GraphService.neighbourhood([vase], visible).lines[(vase.local_id, lid.local_id, prop)] is True
        ResourceLink.objects.create(source=vase, target=lid, property=prop, inverse=False)  # its forward partner
        found = GraphService.neighbourhood([vase], visible).lines
        assert [key for key in found if key[2] == prop] == [(vase.local_id, lid.local_id, prop)]
        assert found[(vase.local_id, lid.local_id, prop)] is False

    def test_a_term_as_start_shows_where_it_is_used(self, museum):
        users, _, made = museum
        body = graph(users, "owner", "voc", TERM).json()
        uri = UriBuilder().resource_uri(made["vase"])
        assert nodes(body)[uri] | {"id": None} == {
            "id": None,
            "name": "Vase",
            "kind": "record",
            "outside": True,
            "slug": "d",
            "local_id": made["vase"].local_id,
        }
        assert (uri, TERM, MATERIAL, False) in lines(body)

    def test_a_vocabulary_entry_has_its_broader_lines(self, vocab):
        users, _, _ = vocab
        body = graph(users, "anonymous", "thes", "KRRSNX").json()
        assert lines(body) == {("KRRSNX", "RSTXXX", BROADER, False)}
        assert [line["name"] for line in body["lines"]] == ["broader"]
        assert nodes(body)["RSTXXX"]["name"] == "Rost" and nodes(body)["RSTXXX"]["kind"] == "term"
        assert lines(graph(users, "anonymous", "thes", "RSTXXX").json()) == {("KRRSNX", "RSTXXX", BROADER, False)}

    def test_a_term_value_with_a_conserfairy_address_is_named(self, vocab, museum):
        users, projects, _ = museum
        uri = UriBuilder().resource_uri(Resource.objects.get(project__slug="thes", local_id="RSTXXX"))
        cup = records(projects["d"], users["owner"]).create({"label": "Cup", "material": [{"uri": uri}]}, OBJ)
        assert (
            ResourceLink.objects.get(source=cup, property=MATERIAL).target is None
        )  # stored as an address (WP-155 D8)
        node = nodes(graph(users, "anonymous", "d", cup.local_id).json())[uri]
        assert (node["name"], node["kind"], node["slug"], node["local_id"]) == ("Rost", "term", "thes", "RSTXXX")

    def test_an_own_entry_named_by_its_address_is_its_own_node(self, museum):
        """Review fix: a term value holding the address of an own record (typed, ADR-0021) is never resolved (WP-155 D8); the
        screen opens nodes that are not `outside` by their id, so the node is keyed by the local id, once, without a loop."""
        users, projects, made = museum
        vase = made["vase"]
        uri = UriBuilder().resource_uri(vase)
        cup = records(projects["d"], users["owner"]).create(
            {"label": "Cup", "material": [{"uri": uri}], "seeAlso": [{"ref": vase.local_id}]}, OBJ
        )
        body = graph(users, "anonymous", "d", cup.local_id).json()
        assert uri not in nodes(body) and nodes(body)[vase.local_id]["outside"] is False
        assert [node["id"] for node in body["nodes"]].count(vase.local_id) == 1
        assert {
            (cup.local_id, vase.local_id, MATERIAL, False),
            (cup.local_id, vase.local_id, SEE_ALSO, False),
        } <= lines(body)

    def test_query_count_per_ring_does_not_grow_with_the_entries(self, museum):
        users, projects, made = museum
        service = records(projects["d"], users["owner"])

        def count() -> int:
            with CaptureQueriesContext(connection) as queries:
                NeighbourhoodService(users["owner"]).of(projects["d"], made["vase"].local_id, depth=2)
            return len(queries)

        before = count()
        for i in range(5):
            service.create({"label": f"Cup {i}", "seeAlso": [{"ref": made["vase"].local_id}]}, OBJ)
        assert count() == before


class TestVisibility:
    def test_unreadable_entries_are_addresses_and_their_links_are_not_counted(self, museum):
        users, _, made = museum
        body = graph(users, "other", "d", made["vase"].local_id).json()
        found = nodes(body)
        # the term's project is private: its address only, no name, no page
        assert found[TERM] == {
            "id": TERM,
            "name": None,
            "kind": "address",
            "outside": True,
            "slug": None,
            "local_id": None,
        }
        assert UriBuilder().resource_uri(made["bowl"]) not in found  # a link from an unreadable project is not shown
        assert len(body["nodes"]) == 4 and body["truncated"] is False

    def test_a_target_whose_project_became_private(self, museum):
        users, projects, made = museum
        Membership.objects.create(project=projects["p"], user=users["editor"], role="viewer")
        uri = UriBuilder().resource_uri(made["vase"])
        assert nodes(graph(users, "editor", "p", made["bowl"].local_id).json())[uri]["name"] == "Vase"
        Project.objects.filter(pk=projects["d"].pk).update(visibility=Project.Visibility.PRIVATE)
        Membership.objects.filter(project=projects["d"], user=users["editor"]).delete()
        assert nodes(graph(users, "editor", "p", made["bowl"].local_id).json())[uri] == {
            "id": uri,
            "name": None,
            "kind": "address",
            "outside": True,
            "slug": None,
            "local_id": None,
        }


class TestEndpoint:
    @pytest.mark.parametrize(
        "actor,slug,status",
        [
            ("anonymous", "d", 200),
            ("other", "d", 200),
            ("owner", "p", 200),
            ("anonymous", "p", 404),
            ("other", "p", 404),
        ],
    )
    def test_readable_projects_only(self, museum, actor, slug, status):
        users, _, made = museum
        start = made["vase"] if slug == "d" else made["bowl"]
        assert graph(users, actor, slug, start.local_id).status_code == status

    def test_unknown_and_deprecated_starts_are_not_found(self, museum):
        users, _, made = museum
        assert graph(users, "owner", "d", "MXXXXX").status_code == 404
        response = graph(users, "owner", "d", made["old"].local_id)
        assert response.status_code == 404 and response.json()["code"] == "resource.not_found"
        assert Resource.objects.get(pk=made["old"].pk).status == Resource.Status.DEPRECATED


def chain(projects, users, made) -> tuple[Resource, Resource]:
    """A knob linked to the lid and a box linked to the knob: from the vase 3 and 4 steps away (vase ← jar ← lid ← knob ← box)."""
    service = records(projects["d"], users["owner"])
    knob = service.create({"label": "Knob", "seeAlso": [{"ref": made["lid"].local_id}]}, OBJ)
    return knob, service.create({"label": "Box", "seeAlso": [{"ref": knob.local_id}]}, OBJ)


class TestSteps:
    def test_three_steps_and_all_reach_entries_three_and_more_links_away(self, museum):
        users, projects, made = museum
        knob, box = chain(projects, users, made)
        three = nodes(graph(users, "anonymous", "d", made["vase"].local_id, depth=3).json())
        assert knob.local_id in three and box.local_id not in three
        every = graph(users, "anonymous", "d", made["vase"].local_id, depth=MAX_DEPTH).json()
        assert box.local_id in nodes(every) and every["truncated"] is False and every["too_large"] is False

    def test_all_stops_at_the_cap(self, museum):
        users, projects, made = museum
        chain(projects, users, made)
        visible = ProjectPermissions.visible_projects(users["other"])
        found = GraphService.neighbourhood([made["vase"]], visible, depth=MAX_DEPTH, cap=4)
        assert len(found.nodes) == 4 and found.truncated is True


class TestWholeProject:
    def test_every_active_record_also_unlinked_ones_and_what_they_link_to(self, museum):
        users, projects, made = museum
        bell = records(projects["d"], users["owner"]).create({"label": "Bell"}, OBJ)  # linked to nothing
        response = graph(users, "anonymous", "d", None)
        assert response.status_code == 200
        body = response.json()
        found = nodes(body)
        assert body["start"] is None and body["truncated"] is False and body["too_large"] is False
        assert {made[key].local_id for key in ("vase", "jar", "lid")} | {bell.local_id, TERM, WEB} == set(found)
        assert (made["lid"].local_id, made["jar"].local_id, SEE_ALSO, False) in lines(body)
        assert found[TERM]["name"] is None  # the term's project is private: an address (leak test, whole project)

    def test_unreadable_projects_leak_nothing(self, museum):
        users, _, made = museum
        bowl = UriBuilder().resource_uri(made["bowl"])
        assert bowl in nodes(
            graph(users, "owner", "d", None).json()
        )  # where-used from the private project, for its owner
        other = graph(users, "other", "d", None).json()
        assert bowl not in nodes(other) and all(bowl not in (line["source"], line["target"]) for line in other["lines"])
        assert len(other["nodes"]) == 5 and other["truncated"] is False and other["too_large"] is False

    @pytest.mark.parametrize("cap", [2, 3])  # more entries than the cap; entries fit, their links do not
    def test_above_the_cap_too_large_with_the_most_connected_record(self, museum, monkeypatch, cap):
        users, _, made = museum
        monkeypatch.setattr("core.services.neighbourhood.NEIGHBOURHOOD_CAP", cap)
        body = graph(users, "anonymous", "d", None).json()
        assert body["too_large"] is True and body["truncated"] is True and body["lines"] == []
        assert body["start"] == made["vase"].local_id and [node["id"] for node in body["nodes"]] == [
            made["vase"].local_id
        ]
        assert body["nodes"][0]["name"] == "Vase"

    def test_the_most_connected_record_counts_no_unreadable_links(self, museum):
        users, projects, made = museum
        private = records(projects["p"], users["owner"])
        lid = UriBuilder().resource_uri(made["lid"])
        for i in range(4):
            private.create({"label": f"Cup {i}", "sameAs": [{"uri": lid}]}, OBJ)
        assert ResourceLink.objects.filter(target=made["lid"]).count() == 4  # resolved to the lid
        assert NeighbourhoodService(users["owner"]).most_connected(projects["d"]) == made["lid"]
        assert NeighbourhoodService(users["other"]).most_connected(projects["d"]) == made["vase"]

    @pytest.mark.parametrize(
        "actor,slug,status",
        [("anonymous", "d", 200), ("owner", "p", 200), ("anonymous", "p", 404), ("other", "p", 404)],
    )
    def test_readable_projects_only(self, museum, actor, slug, status):
        users, _, _ = museum
        assert graph(users, actor, slug, None).status_code == status

    def test_query_count_does_not_grow_with_the_entries(self, museum):
        users, projects, made = museum
        service = records(projects["d"], users["owner"])

        def count() -> int:
            with CaptureQueriesContext(connection) as queries:
                NeighbourhoodService(users["owner"]).of(projects["d"])
            return len(queries)

        before = count()
        for i in range(5):
            service.create({"label": f"Cup {i}", "seeAlso": [{"ref": made["vase"].local_id}]}, OBJ)
        assert count() == before
