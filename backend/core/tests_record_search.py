"""WP-139: record names (name properties, fallback), `{uri, label}` references, the search across projects and its visibility."""

import pytest
from django.utils import timezone

from core.models import Membership, Organisation, OrganisationMembership, Project, Release, Resource
from core.services import record_search
from core.services.errors import Invalid
from core.services.importers.ontology import OntologyImportService
from core.services.profiles import ProfileService
from core.services.projects import ProjectService
from core.services.records import RecordService
from core.services.releases import ReleaseService
from core.testing import client_for
from core.testing.profiles import CRM, EX
from core.testing.records import field, step

RDFS_LABEL = "http://www.w3.org/2000/01/rdf-schema#label"
P1, P190 = CRM + "P1_is_identified_by", CRM + "P190_has_symbolic_content"
OBJ, VASE, EVENT = EX + "Obj", EX + "Vase", EX + "Event"
ONTOLOGY = """@prefix owl: <http://www.w3.org/2002/07/owl#> . @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix dcterms: <http://purl.org/dc/terms/> . @prefix ex: <https://example.org/onto/> .
<https://example.org/onto> a owl:Ontology ; dcterms:title "Things"@en ; owl:versionInfo "1.0" .
ex:Obj a owl:Class ; rdfs:label "Object"@en . ex:Vase a owl:Class ; rdfs:subClassOf ex:Obj ; rdfs:label "Vase"@en .
ex:Event a owl:Class ; rdfs:label "Event"@en .
"""
BINDING = [{"scheme": "https://example.org/voc/scheme", "roots": [], "select": "any", "allow_manual": True}]
DATE = [step(CRM + "P4_has_time-span", CRM + "E52_Time-Span"), step(CRM + "P82_at_some_time_within")]
OBJECT_FORM = {
    "class": OBJ,
    "fields": [
        field([step(EX + "note")], "text", "text", "Note", 10),  # the first text field, but not a name property
        field([step(RDFS_LABEL)], "text", "text", "Name", 20),
        field([step(EX + "identifier")], "text", "text", "Identifier", 30),
        field(DATE, "date", "date", "Date", 40),
        field([step(EX + "material")], "concept", "picker", "Material", 50, repeat_at=0, bindings=BINDING),
    ],
    "groups": [],
}
VASE_FORM = {
    "class": VASE,
    "fields": [field([step(RDFS_LABEL)], "text", "text", "Name", 10)],
    "groups": [],
}
EVENT_FORM = {
    "class": EVENT,
    "fields": [
        field([step(EX + "note")], "text", "text", "Note", 10),
        field(
            [step(P1, CRM + "E42_Identifier"), step(P190)], "text", "text", "Number", 20
        ),  # identifies, does not name
        field([step(P1, CRM + "E41_Appellation"), step(P190)], "text", "text", "Title", 30),
        field([step(EX + "of")], "entity", "details", "Object", 40, nesting="reference", target_class=OBJ),
    ],
    "groups": [],
}
NOTE, NAME, TITLE, NUMBER = "note", "label", "P1_is_identified_by@E41_Appellation", "P1_is_identified_by@E42_Identifier"


@pytest.fixture(autouse=True)
def _offline(no_network):
    """Parsers never fetch (ADR-0018)."""


@pytest.fixture
def forms(world):
    """The public profile `forms` (release 1: Object, Vase, Event) on the ontology `things`."""
    users, _ = world
    owner = users["owner"]
    onto, _ = OntologyImportService(owner).run(ONTOLOGY.encode(), "o.ttl", "things", "frozen", visibility="public")
    prof = ProjectService(owner).create(
        {"slug": "forms", "kind": "profile", "title": {"en": "forms"}, "visibility": "public"}
    )
    ProfileService(owner).create(
        prof, Release.objects.filter(project=onto).last(), [OBJECT_FORM, VASE_FORM, EVENT_FORM], OBJ
    )
    ReleaseService(owner).create(prof, "1")
    return users


def documentation(user, slug: str, visibility: str = "private") -> Project:
    project = ProjectService(user).create(
        {"slug": slug, "kind": "documentation", "title": {"en": slug.upper()}, "visibility": visibility}
    )
    ProfileService(user).pin(project, "forms", "1")
    project.refresh_from_db()
    return project


def records(project: Project, user) -> RecordService:
    project.refresh_from_db()
    return RecordService(project, user)


@pytest.fixture
def projects(forms):
    """A and B private (`editor` is a member of both), C public, D private of `other`; each holds a vase named "Vase"."""
    users = forms
    found = {
        "a": documentation(users["owner"], "a"),
        "b": documentation(users["owner"], "b"),
        "c": documentation(users["owner"], "c", "public"),
        "d": documentation(users["other"], "d"),
    }
    for slug in ("a", "b"):
        Membership.objects.create(project=found[slug], user=users["editor"], role="editor")
    for slug, project in found.items():
        owner = users["other" if slug == "d" else "owner"]
        records(project, owner).create({NAME: "Vase"}, VASE)
        records(project, owner).create(
            {TITLE: {"P190_has_symbolic_content": "Vase festival"}}, EVENT
        )  # another class: never a hit for Object
    return users, found


def search(user, slug="a", q="Vase", cls=OBJ) -> dict[str, list[str]]:
    groups = record_search.RecordSearch(user).search(q, cls, slug)
    return {g["group"]: [hit["project_title"]["en"] for hit in g["hits"]] for g in groups}


class TestNames:
    def test_a_name_property_wins_over_the_first_text_field(self, projects):
        users, found = projects
        service = records(found["a"], users["owner"])
        record = service.create({NOTE: "a note", NAME: "Amphora"}, OBJ)
        assert service.names().name(record) == "Amphora"

    def test_p1_with_an_appellation_names_with_an_identifier_does_not(self, projects):
        users, found = projects
        service = records(found["a"], users["owner"])
        record = service.create(
            {NOTE: "n", NUMBER: {"P190_has_symbolic_content": "7"}, TITLE: {"P190_has_symbolic_content": "Fair"}}, EVENT
        )
        assert service.names().name(record) == "Fair"

    def test_an_empty_name_shows_class_notation_and_key_values(self, projects):
        users, found = projects
        service = records(found["a"], users["owner"])
        record = service.create(
            {
                "P4_has_time-span": {"P82_at_some_time_within": "2024-03-01"},
                "material": [{"uri": "https://example.org/voc/wood", "label": {"de": "Holz", "en": "Wood"}}],
            },
            OBJ,
        )
        expected = f"Object · {record.local_id} · 2024-03-01 · Wood"  # ADR-0031 § 3
        assert service.names().name(record) == expected
        assert service.describe(record, service.names())["label"] == expected

    def test_the_fallback_names_the_linked_parent(self, projects):
        users, found = projects
        service = records(found["a"], users["owner"])
        obj = service.create({NAME: "Amphora"}, OBJ)
        event = service.create({"of": {"ref": obj.local_id}}, EVENT)
        assert service.names().name(event) == f"Event · {event.local_id} · Amphora"
        empty = service.create({}, EVENT)
        assert service.names().name(empty) == f"Event · {empty.local_id}"

    def test_q_matches_name_or_notation_only(self, projects):  # ADR-0031 § 3: an identifier is an ordinary field
        users, found = projects
        service = records(found["a"], users["owner"])
        record = service.create({NAME: "Jug", "identifier": "INV 7/1"}, OBJ)
        assert [r.local_id for r in service.records(q="jug")] == [record.local_id]
        assert [r.local_id for r in service.records(q=record.local_id)] == [record.local_id]
        assert list(service.records(q="INV 7/1")) == []


class TestReferences:
    def test_a_pick_from_another_project_keeps_its_name(self, projects):
        users, found = projects
        other = records(found["c"], users["owner"])
        vase = other.records(type_iri=VASE).get()
        uri = record_search.UriBuilder().resource_uri(vase)
        event = records(found["a"], users["owner"]).create({"of": {"uri": uri, "label": {"de": "Vase"}}}, EVENT)
        other.update(vase.local_id, {NAME: "Urn"}, vase.updated_at)
        event.refresh_from_db()
        assert event.data["of"] == {"uri": uri, "label": {"de": "Vase"}}
        assert records(found["a"], users["owner"]).names().name(event) == f"Event · {event.local_id} · Vase"

    def test_an_over_long_label_is_refused(self, projects):
        users, found = projects
        with pytest.raises(Invalid):
            records(found["a"], users["owner"]).create(
                {"of": {"uri": "https://example.org/x", "label": {"de": "x" * 501}}}, EVENT
            )


class TestSearch:
    def test_groups_in_order_with_subclasses_and_no_private_project_of_others(self, projects):
        users, _ = projects
        assert search(users["editor"]) == {"project": ["A"], "readable": ["B"], "organisation": [], "public": ["C"]}

    def test_visibility_per_caller(self, projects):
        users, _ = projects
        assert search(None) == {
            "project": [],
            "readable": [],
            "organisation": [],
            "public": ["C"],
        }  # anonymous: A is private
        assert search(users["viewer"]) == {
            "project": [],
            "readable": [],
            "organisation": [],
            "public": ["C"],
        }  # no member of anything
        assert search(users["other"]) == {
            "project": [],
            "readable": ["D"],
            "organisation": [],
            "public": ["C"],
        }  # own D, never A or B

    def test_class_filter(self, projects):
        users, _ = projects
        assert search(users["editor"], cls=VASE)["project"] == ["A"]
        assert search(users["editor"], cls=EVENT) == {
            "project": ["A"],
            "readable": ["B"],
            "organisation": [],
            "public": ["C"],
        }
        assert search(users["editor"], cls=EX + "Unknown") == {
            "project": [],
            "readable": [],
            "organisation": [],
            "public": [],
        }

    def test_no_class_searches_every_class_form(self, projects):
        users, _ = projects  # WP-162 D2: the same-as pickers search things of any class
        assert search(users["editor"], cls="") == {
            "project": ["A", "A"],
            "readable": ["B", "B"],
            "organisation": [],
            "public": ["C", "C"],
        }

    def test_caps(self, projects, monkeypatch):
        users, found = projects
        newer = documentation(users["owner"], "c2", "public")
        records(newer, users["owner"]).create({NAME: "Vase"}, VASE)
        for _ in range(3):
            records(found["a"], users["owner"]).create({NAME: "Vase"}, VASE)
        monkeypatch.setattr(record_search, "HITS_MAX", 2)
        monkeypatch.setattr(record_search, "PROJECTS_MAX", 1)
        assert search(users["editor"]) == {
            "project": ["A", "A"],
            "readable": ["B"],
            "organisation": [],
            "public": ["C2"],
        }

    def test_organisation_group_between_readable_and_public(self, projects):
        users, found = (
            projects  # WP-102: projects of the caller's organisations; private ones stay hidden (ADR-0026 C9)
        )
        leiza = Organisation.objects.create(segment="leiza", name={"en": "L"}, verified_at=timezone.now())
        OrganisationMembership.objects.create(organisation=leiza, user=users["viewer"], role="member")
        OrganisationMembership.objects.create(organisation=leiza, user=users["editor"], role="member")
        Project.objects.filter(slug__in=["b", "c"]).update(organisation=leiza)  # B private, C public
        assert search(users["viewer"]) == {"project": [], "readable": [], "organisation": ["C"], "public": []}
        assert search(users["editor"]) == {"project": ["A"], "readable": ["B"], "organisation": ["C"], "public": []}
        assert search(users["other"]) == {"project": [], "readable": ["D"], "organisation": [], "public": ["C"]}
        assert record_search.GROUPS == ("project", "readable", "organisation", "public")


class TestApi:
    URL = "/api/records/search"

    def get(self, users, actor, **params):
        query = {"q": "Vase", "class": OBJ, **params}
        return client_for(actor, users).get(self.URL, query)

    def test_anonymous_sees_only_public(self, projects):
        users, _ = projects
        response = self.get(users, "anonymous", slug="a")
        assert response.status_code == 200
        groups = {g["group"]: g["hits"] for g in response.json()}
        assert groups["project"] == [] and groups["readable"] == []
        assert [(h["label"], h["project_title"], h["class_label"]) for h in groups["public"]] == [
            ("Vase", {"en": "C"}, {"en": "Vase"})
        ]

    def test_a_member_sees_own_projects(self, projects):
        users, found = projects
        groups = {g["group"]: g["hits"] for g in self.get(users, "editor", slug="a").json()}
        vase = Resource.objects.get(project=found["a"], type=VASE)
        assert [h["project_title"]["en"] for h in groups["project"] + groups["readable"]] == ["A", "B"]
        assert groups["project"][0]["uri"].endswith("/" + vase.local_id)

    def test_short_queries_are_refused(self, projects):
        users, _ = projects
        assert self.get(users, "editor", q="V").status_code == 422
