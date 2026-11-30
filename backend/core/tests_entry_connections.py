"""WP-140: `sameAs`/`seeAlso` of records (schema, rows, export) and the Connections of every entry (grouping, caps, visibility)."""

import pytest
from rdflib import RDFS, URIRef
from rdflib.namespace import OWL

from core.models import Membership, Project, Release, Resource, ResourceLink
from core.services import entry_connections
from core.services.errors import Invalid
from core.services.graph import GraphService
from core.services.identifiers import UriBuilder
from core.services.importers.ontology import OntologyImportService
from core.services.profile_schema import LINK_KEYS, LINKS_MAX
from core.services.profiles import ProfileService
from core.services.projects import ProjectService
from core.services.record_export import RecordExportService
from core.services.records import RecordService
from core.services.releases import ReleaseService
from core.testing import client_for
from core.testing.profiles import EX
from core.testing.records import field, step

RDFS_LABEL = "http://www.w3.org/2000/01/rdf-schema#label"
SAME_AS, SEE_ALSO = LINK_KEYS["sameAs"], LINK_KEYS["seeAlso"]
OBJ, MATERIAL, TERM = EX + "Obj", EX + "material", "https://example.org/voc/a"
ONTOLOGY = """@prefix owl: <http://www.w3.org/2002/07/owl#> . @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix dcterms: <http://purl.org/dc/terms/> . @prefix ex: <https://example.org/onto/> .
<https://example.org/onto> a owl:Ontology ; dcterms:title "Things"@en ; owl:versionInfo "1.0" .
ex:Obj a owl:Class ; rdfs:label "Object"@en .
ex:material a owl:ObjectProperty ; rdfs:label "material"@en .
"""
EXTENSION = """@prefix owl: <http://www.w3.org/2002/07/owl#> . @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix dcterms: <http://purl.org/dc/terms/> . @prefix ext: <https://example.org/ext/> .
<https://example.org/ext> a owl:Ontology ; dcterms:title "Ext"@en ; owl:versionInfo "1.0" .
ext:Bowl a owl:Class ; rdfs:label "Bowl"@en ; rdfs:subClassOf <https://example.org/onto/Obj> .
"""
OBJECT_FORM = {
    "class": OBJ,
    "fields": [
        field([step(RDFS_LABEL)], "text", "text", "Name", 10),
        field([step(EX + "identifier")], "text", "text", "Identifier", 20),
        field([step(MATERIAL)], "concept", "picker", "Material", 30, repeat_at=0),
    ],
    "groups": [],
}


@pytest.fixture(autouse=True)
def _offline(no_network):
    """Parsers never fetch (ADR-0018)."""


def documentation(user, slug: str) -> Project:
    project = ProjectService(user).create({"slug": slug, "kind": "documentation", "title": {"en": slug.upper()}})
    ProfileService(user).pin(project, "forms", "1")
    project.refresh_from_db()
    return project


def records(project: Project, user) -> RecordService:
    project.refresh_from_db()
    return RecordService(project, user)


@pytest.fixture
def linked(voc):
    """A and B private documentation projects on the public profile `forms`; `editor` is a member of both, `viewer` of B only.
    B holds the vase `V1AAAA`; `voc` holds the term `a`."""
    users, _ = voc
    owner = users["owner"]
    onto, _ = OntologyImportService(owner).run(ONTOLOGY.encode(), "o.ttl", "things", "frozen", visibility="public")
    prof = ProjectService(owner).create(
        {"slug": "forms", "kind": "profile", "title": {"en": "forms"}, "visibility": "public"}
    )
    ProfileService(owner).create(prof, Release.objects.filter(project=onto).last(), [OBJECT_FORM])
    ReleaseService(owner).create(prof, "1")
    a, b = documentation(owner, "a"), documentation(owner, "b")
    for project in (a, b):
        Membership.objects.create(project=project, user=users["editor"], role="editor")
    Membership.objects.create(project=b, user=users["viewer"], role="viewer")
    vase = records(b, owner).create({"label": "Vase", "identifier": "V1"}, OBJ, notation="V2AAAA")
    return users, a, b, vase


def vase_uri(vase: Resource) -> str:
    return UriBuilder().resource_uri(vase)


def connections(users, actor: str, url: str) -> tuple[int, dict]:
    response = client_for(actor, users).get(url)
    return response.status_code, response.json()


class TestSchema:
    def test_same_as_and_see_also_are_accepted_on_every_record(self, linked):
        users, a, _, vase = linked
        data = {"label": "Jar", "sameAs": [{"uri": vase_uri(vase), "label": {"en": "Vase"}}], "seeAlso": []}
        assert records(a, users["owner"]).create(data, OBJ).data["sameAs"][0]["uri"] == vase_uri(vase)

    @pytest.mark.parametrize(
        "links",
        [
            [{"uri": "https://example.org/x"}] * (LINKS_MAX + 1),
            [{"uri": "https://example.org/x", "label": {"en": "x" * 501}}],
            [{"identifier": "X1"}],  # a link names a record or an address, never a local identifier only
        ],
    )
    def test_too_many_too_long_or_wrong_shape_is_refused(self, linked, links):
        users, a, _, _ = linked
        with pytest.raises(Invalid) as error:
            records(a, users["owner"]).create({"seeAlso": links}, OBJ)
        assert error.value.code == "record.structure"

    def test_a_link_to_the_record_itself_is_refused(self, linked):
        users, a, _, _ = linked
        service = records(a, users["owner"])
        record = service.create({"identifier": "J1"}, OBJ)
        own = UriBuilder().resource_uri(record)
        for link in ({"ref": record.local_id}, {"uri": own}):
            with pytest.raises(Invalid) as error:
                service.update(record.local_id, {"identifier": "J1", "sameAs": [link]}, record.updated_at)
            assert error.value.code == "record.same_as_self"
        with pytest.raises(Invalid) as error:  # on create, the notation it will get
            service.create({"identifier": "J2", "seeAlso": [{"ref": "J2AAAA"}]}, OBJ, notation="J2AAAA")
        assert error.value.code == "record.same_as_self"

    def test_an_unknown_own_record_is_refused(self, linked):
        users, a, _, _ = linked
        with pytest.raises(Invalid) as error:
            records(a, users["owner"]).create({"sameAs": [{"ref": "MXXXXX"}]}, OBJ)
        assert error.value.code == "record.references"


class TestRowsAndExport:
    def test_rows_and_triples_without_the_targets_name(self, linked):
        users, a, b, vase = linked
        service = records(a, users["owner"])
        other = service.create({"identifier": "J0"}, OBJ)
        record = service.create(
            {
                "identifier": "J1",
                "sameAs": [{"uri": vase_uri(vase), "label": {"en": "A stored name"}}],
                "seeAlso": [{"ref": other.local_id}],
            },
            OBJ,
        )
        found = {
            (link.property, link.target_id, link.target_uri) for link in ResourceLink.objects.filter(source=record)
        }
        # another project's record resolves for a writer who can read it, released or not (WP-186 D1)
        assert found == {(SAME_AS, vase.pk, vase_uri(vase)), (SEE_ALSO, other.pk, "")}
        before = vase.data
        vase.refresh_from_db()
        assert vase.data == before  # the target is never changed
        graph = RecordExportService(a, users["owner"]).record(record.local_id).graph
        subject = URIRef(UriBuilder().resource_uri(record))
        assert (subject, OWL.sameAs, URIRef(vase_uri(vase))) in graph
        assert (subject, RDFS.seeAlso, URIRef(UriBuilder().resource_uri(other))) in graph
        assert not list(graph.triples((URIRef(vase_uri(vase)), RDFS.label, None)))

    def test_another_projects_record_resolves_only_for_readers(self, linked):
        """WP-186 D1: unreleased records of a readable project are link targets; a private project's never for a stranger."""
        users, _, b, vase = linked
        stranger = records(documentation(users["other"], "c"), users["other"])

        def target(record: Resource):
            return ResourceLink.objects.get(source=record, property=SAME_AS).target

        assert target(stranger.create({"sameAs": [{"uri": vase_uri(vase)}]}, OBJ)) is None
        Project.objects.filter(pk=b.pk).update(visibility=Project.Visibility.PUBLIC)
        assert not ReleaseService.contains(b, vase.local_id)
        assert target(stranger.create({"sameAs": [{"uri": vase_uri(vase)}]}, OBJ)) == vase


class TestConnections:
    URL = "/api/projects/b/records/V2AAAA/connections"

    def test_the_same_thing_for_a_member_of_both(self, linked):
        users, a, _, vase = linked
        record = records(a, users["editor"]).create({"label": "Jar", "sameAs": [{"uri": vase_uri(vase)}]}, OBJ)
        status, body = connections(users, "editor", self.URL)
        assert status == 200
        [group] = body["groups"]
        assert (group["property"], group["name"], group["inverse"], group["total"]) == (SAME_AS, "sameAs", False, 1)
        assert group["entries"] == [
            {"project_title": {"en": "A"}, "slug": "a", "local_id": record.local_id, "label": "Jar", "kind": "record"}
        ]

    @pytest.mark.parametrize("actor,status", [("anonymous", 404), ("other", 404), ("viewer", 200), ("owner", 200)])
    def test_permission_and_visibility(self, linked, actor, status):
        users, a, _, vase = linked
        records(a, users["editor"]).create({"sameAs": [{"uri": vase_uri(vase)}]}, OBJ)
        code, body = connections(users, actor, self.URL)
        assert code == status
        if status == 200:  # the viewer reads B but not A: the group is missing, nothing counts it
            assert len(body["groups"]) == (1 if actor == "owner" else 0)

    def test_groups_by_relation_newest_first_with_caps_and_totals(self, linked):
        users, a, b, vase = linked
        service = records(a, users["editor"])
        made = [service.create({"label": f"J{i}", "sameAs": [{"uri": vase_uri(vase)}]}, OBJ) for i in range(3)]
        service.create({"label": "S", "seeAlso": [{"uri": vase_uri(vase)}]}, OBJ)
        visible = Project.objects.filter(slug__in=["a", "b"])
        groups = GraphService.incoming(vase, vase_uri(vase), visible, groups=1, per_group=2)
        assert [(g["property"], g["total"]) for g in groups] == [(SAME_AS, 3)]
        assert [r.local_id for r in groups[0]["sources"]] == [made[2].local_id, made[1].local_id]
        assert GraphService.incoming(vase, vase_uri(vase), visible.filter(slug="b")) == []  # A unreadable: nothing

    def test_a_term_used_in_two_projects(self, linked):
        users, a, b, _ = linked
        for project in (a, b):
            records(project, users["editor"]).create({"label": project.slug, "material": [{"uri": TERM}]}, OBJ)
        status, body = connections(users, "editor", f"/api/projects/voc/resources/item/connections?local_id={TERM}")
        assert status == 200
        [group] = body["groups"]
        assert (group["property"], group["label"], group["total"]) == (MATERIAL, {"en": "material"}, 2)
        assert {e["slug"] for e in group["entries"]} == {"a", "b"}
        assert (
            connections(users, "anonymous", f"/api/projects/voc/resources/item/connections?local_id={TERM}")[0] == 404
        )

    def test_names_are_built_once_per_pinned_release(self, linked, monkeypatch):
        """Review 2026-11-17: projects pinning the same profile release share one `RecordNames` (bounded work per request)."""
        users, a, b, _ = linked
        for project in (a, b):
            records(project, users["editor"]).create({"label": project.slug, "material": [{"uri": TERM}]}, OBJ)
        built = []
        real = entry_connections.RecordNames
        monkeypatch.setattr(entry_connections, "RecordNames", lambda profile: built.append(profile) or real(profile))
        status, body = connections(users, "editor", f"/api/projects/voc/resources/item/connections?local_id={TERM}")
        assert status == 200 and {e["label"] for e in body["groups"][0]["entries"]} == {"a", "b"}
        assert len(built) == 1

    def test_a_class_is_a_kind_of_another_projects_class(self, linked):
        users, *_ = linked
        OntologyImportService(users["owner"]).run(EXTENSION.encode(), "e.ttl", "ext", "frozen", visibility="public")
        status, body = connections(
            users, "anonymous", f"/api/projects/things/resources/item/connections?local_id={OBJ}"
        )
        assert status == 200
        [group] = body["groups"]
        assert (group["name"], group["total"]) == ("subClassOf", 1)
        assert group["entries"][0] | {"project_title": None} == {
            "project_title": None,
            "slug": "ext",
            "local_id": "https://example.org/ext/Bowl",
            "label": "Bowl",
            "kind": "class",
        }
