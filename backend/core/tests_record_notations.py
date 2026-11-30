"""WP-186: records are minted like every other resource (ADR-0031 § 1–2): a notation fixed when first saved; deprecated records
stay reachable but read-only (WP-141 D3, Q129)."""

import pytest
from rdflib import URIRef

from core.models import Resource
from core.services.errors import Conflict, Invalid
from core.services.identifiers import STRICT, UriBuilder
from core.services.record_export import RecordExportService
from core.services.records import RecordService
from core.services.releases import ReleaseService
from core.testing import client_for
from core.testing.records import BACK_KEY, INT, LIST_KEY, OBJ, WRITERS

URL = "/api/projects/things/records"


@pytest.fixture(autouse=True)
def _offline(no_network):
    """Parsers never fetch (ADR-0018)."""


def records(things, actor="editor") -> RecordService:
    users, doc = things
    doc.refresh_from_db()
    return RecordService(doc, users[actor])


def deprecate(record: Resource, replaced_by: dict | None = None) -> None:
    RecordService(record.project).deprecate(record.local_id, replaced_by, record.updated_at)
    record.refresh_from_db()


class TestCreate:
    def test_a_generated_notation(self, things):
        record = records(things).create({"identifier": "INV 12/3"}, OBJ)
        assert STRICT.fullmatch(record.local_id) and record.type == OBJ

    def test_a_typed_notation(self, things):
        assert records(things).create({"identifier": "A"}, OBJ, notation="K7P2QX").local_id == "K7P2QX"

    def test_a_taken_notation_is_refused(self, things):
        intervention = records(things).create({}, INT)
        with pytest.raises(Conflict) as exc:
            records(things).create({"identifier": "A"}, OBJ, notation=intervention.local_id)
        assert exc.value.code == "resource.exists" and exc.value.params == {"id": intervention.local_id}
        assert Resource.objects.filter(project=things[1]).count() == 1

    @pytest.mark.parametrize("notation", ["object/A1", "k7p2qx", "K7P2Q", "../../x"])
    def test_an_invalid_notation_is_refused(self, things, notation):
        with pytest.raises(Invalid) as exc:
            records(things).create({}, OBJ, notation=notation)
        assert exc.value.code == "resource.notation_invalid"

    def test_the_uri_is_namespace_and_notation(self, things):
        record = records(things).create({"name": "Vase"}, OBJ, notation="K7P2QX")
        uri = URIRef(UriBuilder().project_namespace(things[1]) + "K7P2QX")
        assert uri == URIRef(UriBuilder().resource_uri(record))
        assert (uri, None, None) in RecordExportService(things[1]).all().graph


class TestUpdate:
    def test_a_changed_identifier_keeps_the_address(self, things):
        obj = records(things).create({"identifier": "A1", "name": "Vase"}, OBJ)
        moved = records(things).update(obj.local_id, {"identifier": "A2", "name": "Vase"}, obj.updated_at)
        assert moved.local_id == obj.local_id and moved.data["identifier"] == "A2"

    def test_a_released_record_saves_a_new_identifier(self, things):
        users, doc = things
        obj = records(things).create({"identifier": "A1"}, OBJ)
        ReleaseService(users["owner"]).create(doc, "1")
        assert records(things).update(obj.local_id, {"identifier": "A2"}, obj.updated_at).local_id == obj.local_id

    def test_a_deprecated_record_cannot_be_changed(self, things):
        obj = records(things).create({"identifier": "A1"}, OBJ)
        deprecate(obj)
        with pytest.raises(Conflict) as exc:
            records(things).update(obj.local_id, {"identifier": "A3"}, obj.updated_at)
        assert exc.value.code == "record.deprecated"


class TestDeprecated:
    def test_linked_lists_count_only_active_records(self, things):
        """Q129: a deprecated child leaves its parent's linked list and no longer fills its mandatory list."""
        service = records(things)
        obj = service.create({"identifier": "A1", "name": "Vase"}, OBJ)
        intervention = service.create({"name": "Cleaning", BACK_KEY: {"ref": obj.local_id}}, INT)
        deprecate(intervention)
        obj.refresh_from_db()
        service.update(obj.local_id, {"identifier": "A1", "name": "Vase"}, obj.updated_at)
        obj.refresh_from_db()
        assert service.describe(obj, service.names(), linked=True)["linked"][LIST_KEY] == []
        assert any(i["path"] == f"/{LIST_KEY}" and i["level"] == "violation" for i in obj.issues)

    def test_the_replacement_cannot_be_deleted_while_the_replaced_record_names_it(self, things):
        """Review 2026-11-17: `replaced_by` is no link row, so a delete of the replacement must check it itself."""
        old, new = records(things).create({"identifier": "C1"}, OBJ), records(things).create({"identifier": "C2"}, OBJ)
        deprecate(old, {"ref": new.local_id})
        with pytest.raises(Conflict) as exc:
            records(things).delete(new.local_id)
        assert exc.value.code == "record.referenced" and exc.value.errors == [old.local_id]

    def test_list_hides_deprecated_records_by_default(self, things):
        old, new = records(things).create({"identifier": "A1"}, OBJ), records(things).create({"identifier": "A2"}, OBJ)
        deprecate(old, {"ref": new.local_id})
        client = client_for("viewer", things[0])

        def ids(query=""):
            return {r["id"] for r in client.get(f"{URL}?type={OBJ}{query}").json()["items"]}

        assert ids() == {new.local_id}
        assert ids("&status=deprecated") == {old.local_id}
        assert ids("&status=all") == {old.local_id, new.local_id}
        page = client.get(f"{URL}/{old.local_id}").json()  # the page stays reachable (D3)
        assert page["status"] == "deprecated" and page["replaced_by"] == {"ref": new.local_id}


class TestApi:
    @pytest.mark.parametrize("actor,expected", WRITERS)
    def test_create_with_a_notation(self, things, actor, expected):
        body = {"data": {"identifier": "A"}, "notation": "K7P2QX", "class": OBJ}
        response = client_for(actor, things[0]).post(URL, body, content_type="application/json")
        assert response.status_code == (expected or 201)
        if expected is None:
            assert response.json()["id"] == "K7P2QX"

    def test_the_replace_action_is_gone(self, things):
        record = records(things).create({"identifier": "A"}, OBJ)
        body = {"data": {}, "updated_at": record.updated_at.isoformat()}
        response = client_for("editor", things[0]).post(f"{URL}/{record.local_id}/replace", body, "application/json")
        assert response.status_code in (404, 405)

    def test_an_address_with_a_path_part_is_no_record_path(self, things):
        response = client_for("viewer", things[0]).get(f"{URL}/object/A1")
        assert response.status_code == 404
