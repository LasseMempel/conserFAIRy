"""WP-075 (ADR-0024 A4): record writes and the pin take the project row lock first; the record type follows the pin; the resources
API refuses writes to documentation projects."""

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext

from core.models import Project, Release
from core.services.errors import Conflict, Invalid
from core.services.profiles import ProfileService
from core.services.projects import ProjectService
from core.services.records import RecordService
from core.services.releases import ReleaseService
from core.testing import call, client_for
from core.testing.records import BACK_KEY, DOC, EX, INT, OBJ, READERS, WRITERS, documentation, field, step
from core.schemas.profiles import one_form
from core.testing.profiles import set_fields
from core.testing.locks import second_waits

NAME = [field([step(EX + "name")], "text", "text", "Name")]
OTHER = [field([step(EX + "other")], "text", "text", "Other")]


@pytest.fixture(autouse=True)
def _offline(no_network):
    """Parsers never fetch (ADR-0018)."""


@pytest.fixture
def pinned(world, ontology):
    """A documentation project pinned to release 1 (field `name`) of profile `p1`, which also has release 2 (only `other`)."""
    users, _ = world
    doc = documentation(users, ontology, NAME)
    profile = Project.objects.get(slug="p1")
    set_fields(users["owner"], profile, OTHER)
    ReleaseService(users["owner"]).create(profile, "2")
    return users, doc


def stale(doc: Project, user) -> RecordService:
    """A service built from a `Project` loaded before the other transaction committed (a request that started earlier)."""
    return RecordService(Project.objects.get(pk=doc.pk), user)


@pytest.mark.django_db(transaction=True)
class TestLocks:
    def test_record_create_waiting_for_a_pin_is_checked_against_the_new_release(self, pinned):
        users, doc = pinned
        service = stale(doc, users["editor"])
        blocked, result = second_waits(
            lambda: ProfileService(users["owner"]).pin(doc, "p1", "2"), lambda: service.create({"name": "x"}, DOC)
        )
        assert blocked
        assert isinstance(result, Invalid), result

    def test_record_fitting_the_new_release_is_saved_after_the_pin(self, pinned):
        users, doc = pinned
        service = stale(doc, users["editor"])
        blocked, result = second_waits(
            lambda: ProfileService(users["owner"]).pin(doc, "p1", "2"), lambda: service.create({"other": "y"}, DOC)
        )
        assert blocked and result.data == {"other": "y"}

    def test_pin_waits_for_a_record_write_and_sees_it(self, pinned):
        users, doc = pinned
        blocked, result = second_waits(
            lambda: RecordService(doc, users["editor"]).create({"name": "x"}, DOC),
            lambda: ProfileService(users["owner"]).pin(Project.objects.get(pk=doc.pk), "p1", "2"),
        )
        assert blocked
        assert isinstance(result, Conflict), result
        assert Project.objects.get(pk=doc.pk).pinned_profile_release.version == "1"

    def test_update_and_delete_wait_for_the_project_lock(self, pinned):
        users, doc = pinned
        record = RecordService(doc, users["editor"]).create({"name": "x"}, DOC)
        lock = lambda: Project.objects.select_for_update().get(pk=doc.pk)  # noqa: E731
        blocked, result = second_waits(
            lock, lambda: stale(doc, users["editor"]).update(record.local_id, {"name": "y"}, record.updated_at)
        )
        assert blocked and result.data == {"name": "y"}
        blocked, result = second_waits(lock, lambda: stale(doc, users["editor"]).delete(record.local_id))
        assert blocked and result is None
        assert not doc.resources.exists()

    def test_child_waits_for_a_parent_write_and_then_clears_its_warning(self, things):
        """WP-155 D7: the parent's linked-list issues are recomputed in the child's transaction, after the project lock."""
        users, doc = things
        obj = RecordService(doc, users["editor"]).create({"identifier": "A"}, OBJ)
        assert obj.issues
        blocked, result = second_waits(
            lambda: RecordService(doc, users["editor"]).update(obj.local_id, {"name": "Vase"}, obj.updated_at),
            lambda: stale(doc, users["editor"]).create({BACK_KEY: {"ref": obj.local_id}}, INT),
        )
        assert blocked and result.type == INT, result
        obj.refresh_from_db()
        assert obj.data == {"name": "Vase"} and obj.issues == []


class TestRePin:
    def test_re_pin_updates_the_issues_in_one_statement(self, world, ontology):
        users, _ = world
        doc = documentation(users, ontology, NAME)
        record = RecordService(doc, users["owner"]).create({"name": "x"}, DOC)
        assert record.issues == []
        other = ProjectService(users["owner"]).create({"slug": "p2", "kind": "profile", "title": {"en": "p2"}})
        mandatory = [
            field([step(EX + "name")], "text", "text", "Name"),
            field([step(EX + "note")], "text", "text", "Note", 20, "mandatory"),
        ]
        ProfileService(users["owner"]).create(
            other, Release.objects.filter(project=ontology).last(), **one_form(EX + "Doc", mandatory)
        )
        ReleaseService(users["owner"]).create(other, "1")
        with CaptureQueriesContext(connection) as queries:
            ProfileService(users["owner"]).pin(doc, "p2", "1")
        updates = [q["sql"] for q in queries if q["sql"].startswith('UPDATE "core_resource"')]
        assert len(updates) == 1
        record.refresh_from_db()
        assert record.type == EX + "Doc" and record.issues
        listed = client_for("owner", users).get(f"/api/projects/{doc.slug}/records?type={EX}Doc").json()["items"]
        assert [item["type"] for item in listed] == [EX + "Doc"]


class TestResourcesApiOnDocumentation:
    """Writes answer 404 for everyone who may write (records only through the records API); reads and denials are unchanged."""

    @pytest.fixture
    def record(self, setup):
        users, doc = setup
        return RecordService(doc, users["editor"]).create({}, DOC)

    @pytest.mark.parametrize("actor,expected", WRITERS)
    def test_writes(self, setup, record, actor, expected):
        client, item = client_for(actor, setup[0]), f"/api/projects/doc/resources/item?local_id={record.local_id}"
        expected = expected or 404
        assert (
            call(
                client,
                "post",
                "/api/projects/doc/resources",
                {"type": "skos:Concept", "data": {"prefLabel": {"en": "intruder"}}},
            ).status_code
            == expected
        )
        base = record.updated_at.isoformat()
        assert call(client, "put", item, {"data": {}, "updated_at": base}).status_code == expected
        assert (
            call(client, "post", item.replace("item?", "item/deprecate?"), {"updated_at": base}).status_code == expected
        )
        assert client.delete(item).status_code == expected
        assert setup[1].resources.count() == 1

    @pytest.mark.parametrize("actor,expected", READERS)
    def test_reads(self, setup, record, actor, expected):
        response = client_for(actor, setup[0]).get(f"/api/projects/doc/resources/item?local_id={record.local_id}")
        assert response.status_code == expected
