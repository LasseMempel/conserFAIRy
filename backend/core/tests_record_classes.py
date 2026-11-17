"""WP-148: records of every class form, addresses `<word>/<id>`, per-class validation, schema, re-pin, search, export, permissions."""

import re

import pytest
from rdflib import RDF, URIRef

from core.models import Project, Release
from core.schemas.fields import without_code
from core.schemas.profiles import one_form
from core.services.errors import Conflict, Invalid
from core.services.identifiers import UriBuilder
from core.services.profiles import ProfileService
from core.services.projects import ProjectService
from core.services.record_addresses import ADDRESS_PATTERN, RecordAddress
from core.services.record_export import RecordExportService
from core.services.records import RecordService
from core.services.releases import ReleaseService
from core.testing import call, client_for
from core.testing.profiles import EX
from core.testing.records import (
    BACK_KEY,
    INT,
    INTERVENTION,
    LIST_KEY,
    OBJ,
    OBJECT,
    P31,
    READERS,
    WRITERS,
    field,
    step,
)

URL = "/api/projects/things/records"


@pytest.fixture(autouse=True)
def _offline(no_network):
    """Parsers and pyshacl never fetch (ADR-0018)."""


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

    @pytest.mark.parametrize("path,ok", [("object/A-1", True), ("A-1", False), ("/A-1", False), ("new", False)])
    def test_addresses_always_have_a_word(self, path, ok):  # Q117
        assert bool(re.fullmatch(ADDRESS_PATTERN, path)) is ok


class TestService:
    def test_addresses_from_identifier_or_uuid_and_clash(self, things):
        obj, intervention = object_and_intervention(things)
        assert obj.local_id == "object/INV-12-3" and obj.type == OBJ
        assert re.fullmatch(r"intervention/[0-9a-f-]{36}", intervention.local_id) and intervention.type == INT
        for same in ("INV 12/3", "INV-12-3"):
            with pytest.raises(Conflict) as exc:
                records(things).create({"identifier": same})
            assert exc.value.code == "record.address_taken" and exc.value.params == {"address": "object/INV-12-3"}

    def test_update_without_identifier_keeps_the_address(self, things):
        """WP-141: only a new identifier moves a record; an emptied one keeps the address, a generated UUID never changes."""
        obj, intervention = object_and_intervention(things)
        assert records(things).update(obj.local_id, {"name": "x"}, obj.updated_at).local_id == "object/INV-12-3"
        assert records(things).update(intervention.local_id, {"name": "y"}, intervention.updated_at).local_id == (
            intervention.local_id
        )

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
        """D11: the list field has no key in the parent's data; its obligation warns until a record links to it (WP-155)."""
        with pytest.raises(Invalid):
            records(things).create({LIST_KEY: [{"ref": "intervention/x"}]})
        issues = records(things).create({"identifier": "A"}).issues
        assert [(i["path"], i["code"]) for i in issues] == [(f"/{LIST_KEY}", "field.missing")]

    @pytest.mark.parametrize("word,code", [("", "profile.word_missing"), ("new", "profile.word_reserved")])
    def test_every_class_form_has_a_word(self, world, ontology, word, code):  # Q117
        owner = world[0]["owner"]
        prof = ProjectService(owner).create({"slug": "plain", "kind": "profile", "title": {"en": "plain"}})
        release = Release.objects.filter(project=ontology).last()
        with pytest.raises(Invalid) as exc:
            ProfileService(owner).create(prof, release, **one_form(EX + "Doc", [], word=word))
        assert code in [item.code for item in exc.value.items]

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
        assert [item.params["label"] for item in exc.value.items] == [
            "intervention · Vase"
        ]  # its fallback name (WP-139)

    def test_new_word_and_identifier_field_change_only_new_addresses(self, things):  # WP-158 D3
        users, doc = things
        obj, _ = object_and_intervention(things)
        prof = Project.objects.get(slug="forms")
        renamed = {**OBJECT, "word": "thing", "identifier_field": None}
        ProfileService(users["owner"]).update(prof, [renamed, INTERVENTION], OBJ)
        ReleaseService(users["owner"]).create(prof, "2")
        ProfileService(users["owner"]).pin(doc, "forms", "2")
        new = records(things).create({"identifier": "INV 9"})
        obj.refresh_from_db()
        assert obj.local_id == "object/INV-12-3"
        assert re.fullmatch(r"thing/[0-9a-f-]{36}", new.local_id)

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
        clean = records(things).create({"name": "Cleaning", BACK_KEY: {"ref": obj.local_id}}, INT)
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
        obj = records(things).create({"identifier": "LONE"})  # nothing links to it, so it can be deleted
        url = f"{URL}/{obj.local_id}"
        loaded = client_for("editor", things[0]).get(url).json()["updated_at"]
        assert call(client, "put", url, {"data": {"name": "y"}, "updated_at": loaded}).status_code == (expected or 200)
        assert client.delete(url).status_code == (expected or 204)

    def test_unknown_class_bad_addresses_and_other_projects(self, things, setup):
        client = client_for("owner", things[0])
        assert call(client, "post", URL, {"data": {}, "class": EX + "Nothing"}).json()["code"] == "record.class_unknown"
        assert client.get(f"{URL}/schema", {"class": EX + "Nothing"}).status_code == 422
        for bad in ("a/b/c", "object/..", "Object/x", "object/a%20b", "INV-12-3"):  # Q117: never without a word
            assert client.get(f"{URL}/{bad}").status_code in (404, 422)
        users, doc = setup  # `doc`, pinned to another profile: its records are not reachable through `things`
        other = RecordService(doc, users["owner"]).create({})
        assert client.get(f"{URL}/{other.local_id}").status_code == 404
        assert client.get(f"/api/projects/doc/records/{other.local_id}").status_code == 200


def test_project_detail_lists_the_class_forms_default_first(things):
    """WP-135 D14: what "New …" offers; a class without a label in the data model is named by its word."""
    body = client_for("viewer", things[0]).get("/api/projects/things").json()
    assert body["pinned_profile"]["class_forms"] == [
        {"uri": OBJ, "word": "object", "label": {"en": "object"}},
        {"uri": INT, "word": "intervention", "label": {"en": "intervention"}},
    ]


@pytest.mark.parametrize(
    "label,plain", [("E22 Human-Made Object", "Human-Made Object"), ("Objekt", "Objekt"), ("E7_Activity", "Activity")]
)
def test_class_labels_lose_their_code(label, plain):
    assert without_code(label) == plain
