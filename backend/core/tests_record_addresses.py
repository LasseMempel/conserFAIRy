"""WP-141: record addresses follow the identifier before a release; released records are replaced (ADR-0028 § 2, ADR-0004)."""

import pytest
from rdflib import Literal, URIRef
from rdflib.namespace import DCTERMS, OWL

from core.models import Resource, ResourceLink
from core.services.errors import Conflict
from core.services.identifiers import UriBuilder
from core.services.record_export import RecordExportService
from core.services.record_moves import RecordMoves
from core.services.records import RecordService
from core.services.releases import ReleaseService
from core.testing import client_for
from core.testing.records import BACK_KEY, INT, LIST_KEY, OBJ, P31, WRITERS

URL = "/api/projects/things/records"


@pytest.fixture(autouse=True)
def _offline(no_network):
    """Parsers never fetch (ADR-0018)."""


def records(things, actor="editor") -> RecordService:
    users, doc = things
    doc.refresh_from_db()
    return RecordService(doc, users[actor])


def targets(record: Resource) -> list[str]:
    return sorted(link.target.local_id for link in ResourceLink.objects.filter(source=record, target__isnull=False))


def foreign_link(world, record: Resource) -> ResourceLink:
    """A resolved row from another project to `record` (other projects' record URIs resolve only from WP-166, Q127)."""
    other = Resource.objects.create(project=world[1]["public"], type=OBJ, local_id="elsewhere", data={})
    uri = UriBuilder().project_namespace(record.project) + record.local_id
    return ResourceLink.objects.create(source=other, property=P31, target=record, target_uri=uri)


@pytest.fixture
def linked(things):
    """`object/A1`, an intervention in its linked list, and `object/B` that is the same as it."""
    service = records(things)
    obj = service.create({"identifier": "A1", "name": "Vase"})
    intervention = service.create({"name": "Cleaning", BACK_KEY: {"ref": "object/A1"}}, INT)
    same = service.create({"identifier": "B", "sameAs": [{"ref": "object/A1"}, {"uri": "https://example.org/x"}]})
    return obj, intervention, same


def release(things) -> None:
    users, doc = things
    ReleaseService(users["owner"]).create(doc, "1")


class TestRename:
    def test_a_new_identifier_moves_the_record_and_its_own_referrers(self, things, linked, world):
        obj, intervention, same = linked
        row = foreign_link(world, obj)
        moved = records(things).update(obj.local_id, {"identifier": "A2", "name": "Vase"}, obj.updated_at)
        assert moved.local_id == "object/A2" and moved.pk == obj.pk
        intervention.refresh_from_db(), same.refresh_from_db(), row.refresh_from_db()
        assert intervention.data[BACK_KEY] == {"ref": "object/A2"} and targets(intervention) == ["object/A2"]
        assert same.data["sameAs"] == [{"ref": "object/A2"}, {"uri": "https://example.org/x"}]
        assert row.target is None and row.target_uri.endswith("/object/A1")  # D1: detached, keeps its address
        listed = records(things).describe(moved, records(things).names(), linked=True)["linked"]
        assert [r["id"] for r in listed[LIST_KEY]] == [intervention.local_id]

    def test_a_taken_address_is_refused_and_nothing_is_saved(self, things, linked):
        obj, _, _ = linked
        with pytest.raises(Conflict) as exc:
            records(things).update(obj.local_id, {"identifier": "B"}, obj.updated_at)
        assert exc.value.code == "record.address_taken" and exc.value.params == {"address": "object/B"}
        obj.refresh_from_db()
        assert obj.local_id == "object/A1" and obj.data["name"] == "Vase"

    def test_the_word_stays_the_records_own(self, things, linked):
        obj, _, _ = linked
        Resource.objects.filter(pk=obj.pk).update(local_id="thing/A1")  # a word of an older form release (D4)
        obj.refresh_from_db()
        assert records(things).update(obj.local_id, {"identifier": "A2"}, obj.updated_at).local_id == "thing/A2"

    def test_nested_and_listed_references_are_rewritten(self):
        data = {"part": [{"x": {"ref": "o/1", "label": "keep"}}, {"x": {"uri": "ns/o/1"}}], "other": {"ref": "o/2"}}
        assert RecordMoves._rewritten(data, "o/1", "o/9", "ns/o/1", "ns/o/9") == {
            "part": [{"x": {"ref": "o/9", "label": "keep"}}, {"x": {"uri": "ns/o/9"}}],
            "other": {"ref": "o/2"},
        }

    def test_replaced_by_entries_follow_a_rename(self, things, linked):
        obj, _, _ = linked
        Resource.objects.filter(pk=linked[2].pk).update(status="deprecated", replaced_by={"ref": "object/A1"})
        records(things).update(obj.local_id, {"identifier": "A2"}, obj.updated_at)
        assert Resource.objects.get(pk=linked[2].pk).replaced_by == {"ref": "object/A2"}


class TestReleased:
    def test_a_released_address_stays_and_nothing_is_saved(self, things, linked):
        obj, _, _ = linked
        release(things)
        with pytest.raises(Conflict) as exc:
            records(things).update(obj.local_id, {"identifier": "A2", "name": "Bowl"}, obj.updated_at)
        assert exc.value.code == "record.address_released"
        assert exc.value.params == {"address": "object/A1", "wanted": "object/A2"}
        obj.refresh_from_db()
        assert obj.data["name"] == "Vase"
        # the same identifier saves as before
        assert records(things).update(obj.local_id, {"identifier": "A1", "name": "Bowl"}, obj.updated_at)

    def test_replace_deprecates_and_moves_own_referrers(self, things, linked, world):
        obj, intervention, same = linked
        row = foreign_link(world, obj)
        release(things)
        new = records(things).replace(obj.local_id, {"identifier": "A2", "name": "Vase"}, obj.updated_at)
        obj.refresh_from_db(), intervention.refresh_from_db(), same.refresh_from_db(), row.refresh_from_db()
        assert new.local_id == "object/A2" and new.pk != obj.pk
        assert obj.status == "deprecated" and obj.replaced_by == {"ref": "object/A2"} and obj.local_id == "object/A1"
        assert intervention.data[BACK_KEY] == {"ref": "object/A2"} and targets(intervention) == ["object/A2"]
        assert same.data["sameAs"][0] == {"ref": "object/A2"} and "object/A2" in targets(same)
        assert row.target == obj  # D2: other projects' links stay on the replaced record
        new.refresh_from_db()
        assert not [i for i in new.issues if i["path"] == f"/{LIST_KEY}"]  # its linked list is filled
        graph = RecordExportService(things[1]).all().graph
        old_uri, new_uri = (URIRef(UriBuilder().project_namespace(things[1]) + a) for a in ("object/A1", "object/A2"))
        assert (old_uri, OWL.deprecated, Literal(True)) in graph and (old_uri, DCTERMS.isReplacedBy, new_uri) in graph
        assert (new_uri, OWL.deprecated, None) not in graph

    def test_linked_lists_count_only_active_records(self, things, linked):
        """Q129: a replaced child leaves its parent's linked list and no longer fills its mandatory list."""
        obj, intervention, _ = linked
        Resource.objects.filter(pk=intervention.pk).update(status="deprecated")
        service = records(things)
        service.update(obj.local_id, {"identifier": "A1", "name": "Vase"}, obj.updated_at)
        obj.refresh_from_db()
        assert service.describe(obj, service.names(), linked=True)["linked"][LIST_KEY] == []
        assert any(i["path"] == f"/{LIST_KEY}" and i["level"] == "warning" for i in obj.issues)

    def test_replace_needs_a_released_record_and_another_address(self, things, linked):
        obj, _, _ = linked
        with pytest.raises(Conflict) as exc:
            records(things).replace(obj.local_id, {"identifier": "A2"}, obj.updated_at)
        assert exc.value.code == "record.not_released"
        release(things)
        with pytest.raises(Conflict) as exc:
            records(things).replace(obj.local_id, {"identifier": "A1"}, obj.updated_at)
        assert exc.value.code == "record.address_unchanged"
        with pytest.raises(Conflict) as exc:
            records(things).replace(obj.local_id, {"identifier": "B"}, obj.updated_at)
        assert exc.value.code == "record.address_taken"

    def test_the_replacement_cannot_be_deleted_while_the_replaced_record_names_it(self, things):
        """Review 2026-11-17: `replaced_by` is no link row, so a delete of the replacement must check it itself."""
        old = records(things).create({"identifier": "C1"})
        release(things)
        records(things).replace(old.local_id, {"identifier": "C2"}, old.updated_at)
        with pytest.raises(Conflict) as exc:
            records(things).delete("object/C2")
        assert exc.value.code == "record.referenced" and exc.value.errors == ["object/C1"]

    def test_a_replaced_record_cannot_be_changed(self, things, linked):
        obj, _, _ = linked
        release(things)
        records(things).replace(obj.local_id, {"identifier": "A2"}, obj.updated_at)
        obj.refresh_from_db()
        for write in (records(things).update, records(things).replace):
            with pytest.raises(Conflict) as exc:
                write(obj.local_id, {"identifier": "A3"}, obj.updated_at)
            assert exc.value.code == "record.deprecated"


class TestApi:
    def test_list_hides_replaced_records_by_default(self, things, linked):
        obj, _, _ = linked
        release(things)
        records(things).replace(obj.local_id, {"identifier": "A2"}, obj.updated_at)
        client = client_for("viewer", things[0])

        def ids(query=""):
            return {r["id"] for r in client.get(f"{URL}?type={OBJ}{query}").json()["items"]}

        assert ids() == {"object/A2", "object/B"}
        assert ids("&status=deprecated") == {"object/A1"}
        assert ids("&status=all") == {"object/A1", "object/A2", "object/B"}
        page = client.get(f"{URL}/object/A1").json()  # the page stays reachable (D3)
        assert page["status"] == "deprecated" and page["replaced_by"] == {"ref": "object/A2"}

    @pytest.mark.parametrize("actor,expected", WRITERS)
    def test_replace_permissions(self, things, linked, actor, expected):
        obj, _, _ = linked
        release(things)
        body = {"data": {"identifier": "A2"}, "updated_at": obj.updated_at.isoformat()}
        response = client_for(actor, things[0]).post(f"{URL}/object/A1/replace", body, content_type="application/json")
        assert response.status_code == (expected or 201)
        if expected is None:
            assert response.json()["id"] == "object/A2" and response.json()["status"] == "active"
