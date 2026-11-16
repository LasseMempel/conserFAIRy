"""WP-148: records of every class form, addresses `<word>/<id>`, per-class validation, schema, re-pin, search, export, permissions."""

import re

import pytest
from rdflib import RDF, URIRef

from core.models import Membership, Project, Release
from core.schemas.profiles import one_form
from core.services.errors import Conflict, Invalid
from core.services.identifiers import UriBuilder
from core.services.profiles import ProfileService
from core.services.projects import ProjectService
from core.services.record_addresses import RecordAddress
from core.services.record_export import RecordExportService
from core.services.records import RecordService
from core.services.releases import ReleaseService
from core.testing import call, client_for
from core.testing.profiles import CRM, EX
from core.testing.records import READERS, WRITERS, field, step

OBJ, INT = EX + "Obj", EX + "Intervention"
P31 = CRM + "P31_has_modified"
LIST_KEY, BACK_KEY = "^P31_has_modified", "P31_has_modified"
OBJECT = {
    "class": OBJ,
    "word": "object",
    "identifier_field": "identifier",
    "fields": [
        field([step(EX + "name")], "text", "text", "Name", 10),  # the label field (first text field)
        field([step(EX + "identifier")], "text", "text", "Identifier", 20),
        field(
            [step(P31, inv=True)],
            "entity",
            "details",
            "Interventions",
            30,
            "mandatory",
            repeat_at=0,
            nesting="list",
            target_class=INT,
        ),
    ],
    "groups": [],
}
INTERVENTION = {
    "class": INT,
    "word": "intervention",
    "fields": [
        field([step(EX + "name")], "text", "text", "Name", 10, "mandatory"),
        field([step(P31)], "entity", "details", "Object", 20, nesting="reference", target_class=OBJ),
    ],
    "groups": [],
}
URL = "/api/projects/things/records"


@pytest.fixture(autouse=True)
def _offline(no_network):
    """Parsers and pyshacl never fetch (ADR-0018)."""


@pytest.fixture
def things(world, ontology):
    """Profile `forms` (release 1: Object + Intervention) and the private documentation project `things` with every role."""
    users, _ = world
    owner = users["owner"]
    prof = ProjectService(owner).create({"slug": "forms", "kind": "profile", "title": {"en": "forms"}})
    ProfileService(owner).create(prof, Release.objects.filter(project=ontology).last(), [OBJECT, INTERVENTION], OBJ)
    ReleaseService(owner).create(prof, "1")
    doc = ProjectService(owner).create({"slug": "things", "kind": "documentation", "title": {"en": "things"}})
    for role in ("viewer", "contributor", "editor"):
        Membership.objects.create(project=doc, user=users[role], role=role)
    ProfileService(owner).pin(doc, "forms", "1")
    doc.refresh_from_db()
    return users, doc


def records(things, actor="editor") -> RecordService:
    users, doc = things
    doc.refresh_from_db()
    return RecordService(doc, users[actor])


def object_and_intervention(things):
    service = records(things)
    obj = service.create({"identifier": "INV 12/3", "name": "Vase"})
    intervention = service.create({BACK_KEY: {"ref": obj.local_id}}, INT)
    return obj, intervention


class TestAddresses:
    @pytest.mark.parametrize(
        "value,expected",
        [
            ("INV 12/3", "INV-12-3"),
            ("  a..b  ", "a.b"),
            ("../../etc", "etc"),
            ("a/../b", "a-.-b"),
            ("x?y#z&", "x-y-z"),
            ("Ä Ö", None),
            ("..", None),
            ("", None),
            (12, "12"),
            (True, None),
            (["x"], None),
            ({"x": 1}, None),
            (None, None),
        ],
    )
    def test_normalise(self, value, expected):
        assert RecordAddress.normalise(value) == expected

    def test_never_unsafe_dot_segments_or_too_long(self):
        for value in ("a" * 300, "-." * 200 + "b", "x" + "/.." * 80, "%2e%2e", "‮\u0000a", "~_~"):
            ident = RecordAddress.normalise(value)
            assert ident is None or (re.fullmatch(r"[A-Za-z0-9._~-]{1,200}", ident) and ".." not in ident)
            assert ident is None or not ident.startswith((".", "-"))

    def test_identifier_inside_a_field_with_inner_steps_and_fallback(self):
        assert RecordAddress.identifier({"a": {"b": {"@value": "X"}}}, "a/b") == "X"
        built = RecordAddress.build("object", "identifier", {"identifier": "  "})
        assert re.fullmatch(r"object/[0-9a-f-]{36}", built)
        assert re.fullmatch(r"[0-9a-f-]{36}", RecordAddress.build("", None, {}))


class TestService:
    def test_addresses_from_identifier_or_uuid_and_clash(self, things):
        obj, intervention = object_and_intervention(things)
        assert obj.local_id == "object/INV-12-3" and obj.type == OBJ
        assert re.fullmatch(r"intervention/[0-9a-f-]{36}", intervention.local_id) and intervention.type == INT
        for same in ("INV 12/3", "INV-12-3"):
            with pytest.raises(Conflict) as exc:
                records(things).create({"identifier": same})
            assert exc.value.code == "record.address_taken" and exc.value.params == {"address": "object/INV-12-3"}

    def test_update_keeps_the_address(self, things):
        obj, _ = object_and_intervention(things)
        updated = records(things).update(obj.local_id, {"identifier": "NEW 1"}, obj.updated_at)
        assert updated.local_id == "object/INV-12-3"

    def test_unknown_class(self, things):
        with pytest.raises(Invalid) as exc:
            records(things).create({}, EX + "Nothing")
        assert exc.value.code == "record.class_unknown"

    def test_validation_per_class_form(self, things):
        intervention = records(things).create({}, INT)
        assert [(i["path"], i["code"]) for i in intervention.issues] == [("/name", "field.missing")]
        with pytest.raises(Invalid):
            records(things).create({"identifier": "x"}, INT)  # a field of the object's class form
        with pytest.raises(Invalid):
            records(things).create({"name": 1}, INT)

    def test_a_linked_list_is_not_stored_in_the_parent(self, things):
        """D11, D12: the list field has no key in the parent's data and its obligation warns nothing until WP-155."""
        with pytest.raises(Invalid):
            records(things).create({LIST_KEY: [{"ref": "intervention/x"}]})
        assert records(things).create({"identifier": "A"}).issues == []

    def test_empty_word_and_reserved_ids(self, world, ontology):
        users, _ = world
        owner = users["owner"]
        prof = ProjectService(owner).create({"slug": "plain", "kind": "profile", "title": {"en": "plain"}})
        content = one_form(EX + "Doc", [field([step(EX + "id")], "text", "text", "Id")], word="", identifier_field="id")
        ProfileService(owner).create(prof, Release.objects.filter(project=ontology).last(), **content)
        ReleaseService(owner).create(prof, "1")
        doc = ProjectService(owner).create({"slug": "plain-doc", "kind": "documentation", "title": {"en": "d"}})
        ProfileService(owner).pin(doc, "plain", "1")
        doc.refresh_from_db()
        service = RecordService(doc, owner)
        assert service.create({"id": "A 1"}).local_id == "A-1"
        assert re.fullmatch(r"[0-9a-f-]{36}", service.create({}).local_id)
        with pytest.raises(Conflict):
            service.create({"id": "schema"})

    def test_search_by_address_or_name_and_type(self, things):
        obj, intervention = object_and_intervention(things)
        service = records(things)
        assert [r.local_id for r in service.records(q="inv-12")] == [obj.local_id]
        assert [r.local_id for r in service.records(q="vas")] == [obj.local_id]
        assert [r.local_id for r in service.records(type_iri=INT)] == [intervention.local_id]
        assert list(service.records(type_iri=INT, q="vase")) == []

    def test_identifier_suggestions_walk_every_class_form(self, things):
        records(things).create({BACK_KEY: {"identifier": "X878732"}}, INT)
        assert records(things).identifiers(OBJ, "X87") == ["X878732"]

    def test_release_contains_and_delete_with_a_slash(self, things):
        users, doc = things
        obj, _ = object_and_intervention(things)
        ReleaseService(users["owner"]).create(doc, "1")
        assert ReleaseService.contains(doc, obj.local_id) and not ReleaseService.contains(doc, "object/other")
        with pytest.raises(Conflict) as exc:
            records(things).delete(obj.local_id)
        assert exc.value.code == "record.released"


class TestRePin:
    def test_a_release_without_a_class_form_does_not_fit(self, things):
        users, doc = things
        obj, intervention = object_and_intervention(things)
        prof = Project.objects.get(slug="forms")
        only_object = {**OBJECT, "fields": OBJECT["fields"][:2]}
        ProfileService(users["owner"]).update(prof, [only_object], OBJ)
        ReleaseService(users["owner"]).create(prof, "2")
        report = ProfileService(users["owner"]).pin(doc, "forms", "2", dry_run=True)[1]
        assert [e["id"] for e in report.not_fitting] == [intervention.local_id]
        with pytest.raises(Conflict) as exc:
            ProfileService(users["owner"]).pin(doc, "forms", "2")
        assert exc.value.code == "record.not_fitting"
        assert [item.params["label"] for item in exc.value.items] == [intervention.local_id]

    def test_each_record_against_its_class_form(self, things):
        users, doc = things
        obj, intervention = object_and_intervention(things)
        prof = Project.objects.get(slug="forms")
        note = field([step(EX + "note")], "text", "text", "Note", 30, "mandatory")
        ProfileService(users["owner"]).update(
            prof, [OBJECT, {**INTERVENTION, "fields": INTERVENTION["fields"] + [note]}], OBJ
        )
        ReleaseService(users["owner"]).create(prof, "2")
        ProfileService(users["owner"]).pin(doc, "forms", "2")
        obj.refresh_from_db()
        intervention.refresh_from_db()
        assert obj.issues == [] and obj.type == OBJ
        assert {i["path"] for i in intervention.issues} == {"/name", "/note"}


class TestProfileRules:
    def test_list_needs_the_target_class_form(self):
        with pytest.raises(Invalid) as exc:
            ProfileService.validate([OBJECT], OBJ)
        assert exc.value.items[0].code == "profile.list_target_missing"

    def test_list_needs_the_back_reference(self):
        without = {**INTERVENTION, "fields": INTERVENTION["fields"][:1]}
        with pytest.raises(Invalid) as exc:
            ProfileService.validate([OBJECT, without], OBJ)
        assert exc.value.items[0].code == "profile.list_back_reference_missing"

    def test_reference_without_target_class_form_is_allowed(self):
        assert ProfileService.validate([INTERVENTION], INT)["default_class"] == INT


class TestExport:
    def test_records_under_their_addresses_with_their_class(self, things):
        obj, intervention = object_and_intervention(things)
        writer = RecordExportService(things[1]).all()
        ns = UriBuilder().project_namespace(things[1])
        obj_uri, int_uri = URIRef(ns + "object/INV-12-3"), URIRef(ns + intervention.local_id)
        assert (obj_uri, RDF.type, URIRef(OBJ)) in writer.graph and (int_uri, RDF.type, URIRef(INT)) in writer.graph
        assert (int_uri, URIRef(P31), obj_uri) in writer.graph

    def test_report_per_record_and_referenced_records_are_not_validated(self, things):
        obj, intervention = object_and_intervention(things)
        service = RecordExportService(things[1])
        report = service.shacl(service.all())
        assert {r["record"] for r in report.results} == {intervention.local_id}  # the intervention has no name
        single = service.shacl(service.record(intervention.local_id))
        assert {r["record"] for r in single.results} == {intervention.local_id}
        clean = records(things).create({"name": "Cleaning", BACK_KEY: {"ref": "object/missing"}}, INT)
        assert service.shacl(service.record(clean.local_id)).conforms


class TestApi:
    @pytest.mark.parametrize("actor,expected", READERS)
    def test_reads(self, things, actor, expected):
        obj, intervention = object_and_intervention(things)
        client = client_for(actor, things[0])
        assert client.get(f"{URL}/object/INV-12-3").status_code == expected
        listed = client.get(f"{URL}?type={INT}&q=intervention")
        assert listed.status_code == expected
        default = client.get(f"{URL}/schema?kind=structure")
        schema = client.get(f"{URL}/schema", {"kind": "structure", "class": INT})
        assert schema.status_code == default.status_code == expected
        assert client.get(f"{URL}/object/INV-12-3/export").status_code == expected
        assert client.get(f"{URL}/{intervention.local_id}/shacl").status_code == expected
        if expected == 200:
            assert [item["id"] for item in listed.json()["items"]] == [intervention.local_id]
            assert BACK_KEY in schema.json()["properties"] and LIST_KEY not in default.json()["properties"]
            assert schema["ETag"] != default["ETag"]
            assert client.get(f"{URL}/schema", {"class": INT}, HTTP_IF_NONE_MATCH=schema["ETag"]).status_code == 304
            disposition = client.get(f"{URL}/object/INV-12-3/export")["Content-Disposition"]
            assert disposition == 'attachment; filename="things-object-INV-12-3.ttl"'

    @pytest.mark.parametrize("actor,expected", WRITERS)
    def test_writes(self, things, actor, expected):
        client = client_for(actor, things[0])
        created = call(client, "post", URL, {"data": {"name": "x"}, "class": INT})
        assert created.status_code == (expected or 201)
        obj, _ = object_and_intervention(things)
        url = f"{URL}/{obj.local_id}"
        loaded = client_for("editor", things[0]).get(url).json()["updated_at"]
        assert call(client, "put", url, {"data": {"name": "y"}, "updated_at": loaded}).status_code == (expected or 200)
        assert client.delete(url).status_code == (expected or 204)

    def test_unknown_class_bad_addresses_and_other_projects(self, things, setup):
        client = client_for("owner", things[0])
        assert call(client, "post", URL, {"data": {}, "class": EX + "Nothing"}).json()["code"] == "record.class_unknown"
        assert client.get(f"{URL}/schema", {"class": EX + "Nothing"}).status_code == 422
        for bad in ("a/b/c", "object/..", "Object/x", "object/a%20b"):
            assert client.get(f"{URL}/{bad}").status_code in (404, 422)
        users, doc = setup  # `doc`, pinned to another profile: its records are not reachable through `things`
        other = RecordService(doc, users["owner"]).create({})
        assert client.get(f"{URL}/{other.local_id}").status_code == 404
        assert client.get(f"/api/projects/doc/records/{other.local_id}").status_code == 200
