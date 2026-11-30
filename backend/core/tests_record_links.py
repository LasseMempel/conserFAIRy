"""WP-155: link rows of records, linked lists, parent issues of linked lists, delete rules, `linked` in record reads."""

import pytest

from core.models import Project, Release, Resource, ResourceLink
from core.services.errors import Conflict, Invalid
from core.services.profiles import ProfileService
from core.services.projects import ProjectService
from core.services.record_forms import FormView
from core.services.record_links import RecordLinks
from core.services.records import RecordService
from core.services.releases import ReleaseService
from core.testing import client_for
from core.testing.profiles import CRM, EX
from core.testing.records import (
    DOC,
    BACK_KEY,
    INT,
    INTERVENTION,
    LIST_KEY,
    OBJ,
    OBJECT,
    OBJECTS,
    P31,
    PART,
    READERS,
    field,
    step,
)

URL = "/api/projects/things/records"
TERM = "https://example.org/voc/a"


@pytest.fixture(autouse=True)
def _offline(no_network):
    """Parsers never fetch (ADR-0018)."""


def records(things, actor="editor") -> RecordService:
    users, doc = things
    doc.refresh_from_db()
    return RecordService(doc, users[actor])


def rows(record: Resource) -> list[tuple]:
    return sorted(
        (link.property, link.inverse, link.target and link.target.local_id, link.target_uri)
        for link in ResourceLink.objects.filter(source=record).select_related("target")
    )


def warned(record: Resource) -> bool:
    record.refresh_from_db()
    return any(i["path"] == f"/{LIST_KEY}" and i["level"] == "violation" for i in record.issues)


class TestCollector:
    def test_nested_parts_inverse_steps_terms_and_unresolved(self, things):
        obj = records(things).create({"identifier": "INV 12/3"}, OBJ)
        part, by = step(EX + "part", EX + "Part"), step(EX + "by", inv=True)
        form = FormView.of(
            {
                "class": EX + "Doc",
                "fields": [
                    field([part], "entity", "details", "Part", 10, repeat_at=0, target_class=EX + "Part"),
                    field([part, step(P31)], "entity", "details", "Object", 20, target_class=OBJ),
                    field([by], "concept", "picker", "By", 30),  # a term reached backwards: a row with `inverse`
                    field([step(EX + "type")], "concept", "picker", "Type", 40),
                ],
                "groups": [],
            },
            frozenset({EX + "Doc", OBJ}),
        )
        data = {
            "part": [{"P31_has_modified": {"ref": obj.local_id}}, {"P31_has_modified": {"identifier": "X1"}}],
            "^by": {"uri": "https://example.org/people/1", "label": {"en": "Ann"}},
            "type": {"uri": TERM, "label": {"en": "a"}},
        }
        edges = RecordLinks(things[1]).collect(form, data)
        assert sorted((e.property, e.inverse, e.target and e.target.local_id, e.target_uri) for e in edges) == [
            (P31, False, obj.local_id, ""),
            (EX + "by", True, None, "https://example.org/people/1"),
            (EX + "type", False, None, TERM),
        ]

    def test_unknown_ref_is_rejected(self, things):
        with pytest.raises(Invalid) as exc:
            records(things).create({BACK_KEY: {"ref": "MXXXXX"}}, INT)
        assert exc.value.code == "record.references" and exc.value.items[0].params["address"] == "MXXXXX"
        assert not Resource.objects.filter(project=things[1]).exists()


class TestRows:
    def test_create_update_and_term_rows(self, things, setup):
        service = records(things)
        obj, other = service.create({"identifier": "INV 12/3"}, OBJ), service.create({"identifier": "B"}, OBJ)
        intervention = service.create({BACK_KEY: {"ref": obj.local_id}}, INT)
        assert rows(intervention) == [(P31, False, obj.local_id, "")]
        service.update(intervention.local_id, {BACK_KEY: {"ref": other.local_id}}, intervention.updated_at)
        assert rows(intervention) == [(P31, False, other.local_id, "")]
        users, doc = setup
        term = {"uri": TERM, "label": {"en": "a"}}
        data = {PART: {"P2_has_type": [term]}, OBJECTS: [{"uri": "https://e.org/o"}]}
        record = RecordService(doc, users["editor"]).create(data, DOC)
        assert rows(record) == [
            (CRM + "P2_has_type", False, None, TERM),
            (CRM + "P70_documents", False, None, "https://e.org/o"),
        ]

    def test_re_pin_rewrites_the_rows(self, things):
        """Release 2 links object and intervention through another property with the same local name (same data keys)."""
        users, doc = things
        obj = records(things).create({"identifier": "A"}, OBJ)
        intervention = records(things).create({BACK_KEY: {"ref": obj.local_id}}, INT)
        other = EX + "P31_has_modified"
        moved = [
            {**f, "path": [{**s, "property": other} for s in f["path"]]} if P31 in str(f) else f
            for f in OBJECT["fields"]
        ]
        back = [{**f, "path": [step(other)]} if P31 in str(f) else f for f in INTERVENTION["fields"]]
        prof = Project.objects.get(slug="forms")
        ProfileService(users["owner"]).update(prof, [{**OBJECT, "fields": moved}, {**INTERVENTION, "fields": back}])
        ReleaseService(users["owner"]).create(prof, "2")
        ProfileService(users["owner"]).pin(doc, "forms", "2")
        assert rows(intervention) == [(other, False, obj.local_id, "")]
        assert not warned(obj)


class TestLinkedLists:
    def test_linked_in_creation_order_of_the_list_class_only(self, things):
        service = records(things)
        obj = service.create({"identifier": "A"}, OBJ)
        first = service.create({"name": "first", BACK_KEY: {"ref": obj.local_id}}, INT)
        second = service.create({"name": "second", BACK_KEY: {"ref": obj.local_id}}, INT)
        linked = service.describe(obj, service.names(), linked=True)["linked"]
        assert linked == {
            LIST_KEY: [
                {"id": first.local_id, "type": INT, "label": "first"},
                {"id": second.local_id, "type": INT, "label": "second"},
            ]
        }
        assert service.describe(obj, service.names())["linked"] is None

    def test_a_forward_relation_is_stored_in_the_parent_and_read_back_from_the_child(self, world, ontology):
        """WP-227 D1, D3: the direction decides; a measure stores its steps, a step reads its measure back."""
        owner, has, measure, part = world[0]["owner"], EX + "hasStep", EX + "Measure", EX + "Step"
        name = field([step(EX + "name")], "text", "text", "Name", 10)
        forms = [
            {
                "class": measure,
                "fields": [name, field([step(has)], "entity", "details", "Steps", 20, repeat_at=0, target_class=part)],
            },
            {
                "class": part,
                "fields": [
                    name,
                    field([step(has, inv=True)], "entity", "details", "Measure", 20, target_class=measure),
                ],
            },
        ]
        prof = ProjectService(owner).create({"slug": "steps", "kind": "profile", "title": {"en": "steps"}})
        ProfileService(owner).create(prof, Release.objects.filter(project=ontology).last(), forms)
        ReleaseService(owner).create(prof, "1")
        doc = ProjectService(owner).create({"slug": "steps-doc", "kind": "documentation", "title": {"en": "d"}})
        ProfileService(owner).pin(doc, "steps", "1")
        doc.refresh_from_db()
        service = RecordService(doc, owner)
        one = service.create({"name": "one"}, part)
        whole = service.create({"name": "M", "hasStep": [{"ref": one.local_id}]}, measure)
        assert (rows(whole), rows(one)) == ([(has, False, one.local_id, "")], [])
        linked = service.describe(one, service.names(), linked=True)["linked"]
        assert linked == {"^hasStep": [{"id": whole.local_id, "type": measure, "label": "M"}]}
        with pytest.raises(Invalid):  # read back, never stored in the step
            service.create({"name": "two", "^hasStep": {"ref": whole.local_id}}, part)

    def test_parent_warning_follows_child_create_move_and_delete(self, things):
        service = records(things)
        a, b = service.create({"identifier": "A"}, OBJ), service.create({"identifier": "B"}, OBJ)
        assert warned(a) and warned(b)
        loaded = a.updated_at
        child = service.create({BACK_KEY: {"ref": a.local_id}}, INT)
        assert not warned(a) and warned(b)
        assert a.updated_at == loaded  # the parent's form is not stale
        child = service.update(child.local_id, {BACK_KEY: {"ref": b.local_id}}, child.updated_at)
        assert warned(a) and not warned(b)
        service.delete(child.local_id)
        assert warned(a) and warned(b)


class TestDelete:
    def test_own_linking_records_block(self, things):
        service = records(things)
        obj = service.create({"identifier": "A"}, OBJ)
        service.create({"name": "Cleaning", BACK_KEY: {"ref": obj.local_id}}, INT)
        with pytest.raises(Conflict) as exc:
            service.delete(obj.local_id)
        assert exc.value.code == "record.referenced"
        assert [(i.code, i.params) for i in exc.value.items] == [("record.linked_from", {"label": "Cleaning"})]

    def test_links_from_other_projects_are_detached_and_not_listed(self, things, setup):
        obj = records(things).create({"identifier": "A"}, OBJ)
        users, doc = setup
        foreign = RecordService(doc, users["owner"]).create({}, DOC)
        ResourceLink.objects.create(source=foreign, property=P31, target=obj, target_uri="https://e.org/things/AAAAAA")
        service = records(things)
        assert service.describe(obj, service.names(), linked=True)["linked"] == {LIST_KEY: []}
        assert warned(obj)
        service.delete(obj.local_id)
        link = ResourceLink.objects.get(source=foreign)
        assert link.target is None and link.target_uri == "https://e.org/things/AAAAAA"


class TestApi:
    @pytest.mark.parametrize("actor,expected", READERS)
    def test_get_shows_the_linked_list(self, things, actor, expected):
        obj = records(things).create({"identifier": "INV 12/3"}, OBJ)
        intervention = records(things).create({"name": "Cleaning", BACK_KEY: {"ref": obj.local_id}}, INT)
        response = client_for(actor, things[0]).get(f"{URL}/{obj.local_id}")
        assert response.status_code == expected
        if expected == 200:
            assert response.json()["linked"] == {
                LIST_KEY: [{"id": intervention.local_id, "type": INT, "label": "Cleaning"}]
            }
            assert response.json()["issues"] == []
            assert client_for(actor, things[0]).get(URL).json()["items"][0]["linked"] is None

    def test_delete_refused_names_the_linking_record(self, things):
        obj = records(things).create({"identifier": "A"}, OBJ)
        records(things).create({"name": "Cleaning", BACK_KEY: {"ref": obj.local_id}}, INT)
        response = client_for("editor", things[0]).delete(f"{URL}/{obj.local_id}")
        assert response.status_code == 409 and response.json()["code"] == "record.referenced"
        assert response.json()["items"][0]["params"] == {"label": "Cleaning"}
