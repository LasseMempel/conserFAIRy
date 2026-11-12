"""Records of documentation projects (WP-024): service rules, pin re-validation, identifier suggestions, API permissions."""
import pytest

from core.models import Membership, Project, Resource
from core.services.errors import Conflict, Invalid, NotFound
from core.services.profiles import ProfileService
from core.services.records import RecordService
from core.services.releases import ReleaseService
from core.testing import call, client_for
from core.tests_profiles import GOOD, import_profile, ontology  # noqa: F401 - pytest fixture

OBJ = "https://example.org/onto/Obj"
NAME, PART, OBJECTS = "name", "P70_documents@Part", "P70_documents@Obj"


@pytest.fixture(autouse=True)
def _offline(no_network):
    """Parsers never fetch (ADR-0018)."""


@pytest.fixture
def setup(world, ontology):  # noqa: F811 - pytest fixture
    """A public profile `prof` (base release 0.1) and a private documentation project `doc` with every role, pinned to it."""
    users, _ = world
    import_profile(users["owner"], slug="prof", mode="continued", visibility="public")
    doc = Project.objects.create(slug="doc", kind="documentation", title={"en": "Doc"})
    for name in ("viewer", "contributor", "editor", "owner"):
        Membership.objects.create(project=doc, user=users[name], role=name)
    ProfileService(users["owner"]).pin(doc, "prof", "0.1")
    doc.refresh_from_db()
    return users, doc


def service(setup, actor="editor") -> RecordService:
    users, doc = setup
    doc.refresh_from_db()
    return RecordService(doc, users[actor])


def release_without_name(users) -> None:
    """Release 2 of `prof` without the `Name` field: records holding a name no longer fit its structure."""
    prof = Project.objects.get(slug="prof")
    profile = ProfileService.get(prof)
    fields = [f for f in profile.fields if f["path"][-1]["property"] != "https://example.org/onto/name"]
    ProfileService(users["owner"]).update(prof, fields, profile.groups)
    ReleaseService(users["owner"]).create(prof, "2")


class TestService:
    def test_needs_a_pinned_profile(self, setup):
        users, _ = setup
        doc = Project.objects.create(slug="unpinned", kind="documentation", title={"en": "x"})
        with pytest.raises(Conflict):
            RecordService(doc, users["owner"]).create({})

    def test_only_documentation_projects(self, setup):
        users, _ = setup
        with pytest.raises(NotFound):
            RecordService(Project.objects.get(slug="prof"), users["owner"])

    def test_empty_record_saves_with_warnings(self, setup):
        record = service(setup).create({})
        assert record.type == "https://example.org/onto/Doc" and len(record.local_id) == 36
        assert sorted((i["path"], i["level"]) for i in record.issues) == [(f"/{PART}", "warning"), (f"/{NAME}", "warning")]

    def test_structure_error_is_rejected(self, setup):
        with pytest.raises(Invalid) as exc:
            service(setup).create({NAME: 42})
        assert exc.value.errors[0].startswith(f"/{NAME}")
        assert not Resource.objects.filter(project=setup[1]).exists()

    def test_reference_ids_have_a_length_limit(self, setup):  # ADR-0018 (review WP-024)
        with pytest.raises(Invalid):
            service(setup).create({OBJECTS: [{"ref": "x" * 2001}]})

    def test_control_characters_are_rejected(self, setup):
        with pytest.raises(Invalid):
            service(setup).create({NAME: "bad\x00name"})

    def test_update_removes_the_warning_and_bumps_the_revision(self, setup):
        records = service(setup)
        record = records.create({})
        revision = Project.objects.get(slug="doc").revision
        updated = records.update(record.local_id, {NAME: "Record 1"}, record.updated_at)
        assert [i["path"] for i in updated.issues] == [f"/{PART}"]
        assert records.label(updated, records.label_keys()) == "Record 1"
        assert Project.objects.get(slug="doc").revision == revision + 1

    def test_stale_update_returns_the_current_record(self, setup):
        records = service(setup)
        record = records.create({})
        loaded = record.updated_at
        records.update(record.local_id, {NAME: "first"}, loaded)
        with pytest.raises(Conflict) as exc:
            records.update(record.local_id, {NAME: "second"}, loaded)
        assert exc.value.extra["current"]["data"] == {NAME: "first"}
        assert Resource.objects.get(local_id=record.local_id).data == {NAME: "first"}
        assert records.update(record.local_id, {NAME: "third"}, exc.value.extra["current"]["updated_at"]).data == {NAME: "third"}

    def test_released_records_cannot_be_deleted(self, setup):
        users, doc = setup
        records = service(setup)
        kept, gone = records.create({}), records.create({})
        records.delete(gone.local_id)
        ReleaseService(users["owner"]).create(doc, "1")
        with pytest.raises(Conflict):
            records.delete(kept.local_id)

    def test_identifier_reference_is_info(self, setup):
        record = service(setup).create({NAME: "n", OBJECTS: [{"identifier": "X878732"}, {"uri": "https://example.org/o/1"}]})
        assert {"path": f"/{OBJECTS}/0", "level": "info", "code": "reference.identifier",
                "message": "issues.reference_identifier"} in record.issues

    def test_identifier_suggestions(self, setup):
        records = service(setup)
        records.create({OBJECTS: [{"identifier": "X878732"}, {"identifier": "Y-1"}]})
        records.create({OBJECTS: [{"identifier": "X878799"}]})
        assert records.identifiers(OBJ, "x8787") == ["X878732", "X878799"]
        assert records.identifiers(OBJ, "X878733")[0] == "X878732"  # fuzzy: one character off
        assert records.identifiers("https://example.org/onto/Other", "x8787") == []
        assert records.identifiers(OBJ, "100%") == []  # LIKE wildcards are escaped

    def test_records_filter_by_issue_level(self, setup):
        records = service(setup)
        warned = records.create({})
        info = records.create({NAME: "n", PART: {}, OBJECTS: [{"identifier": "A"}]})
        clean = records.create({NAME: "n", PART: {}})
        def ids(level):
            return {r.local_id for r in records.records(level)}
        assert ids("warning") == {warned.local_id}
        assert ids("info") == {info.local_id}
        assert ids("none") == {clean.local_id}


class TestPin:
    def test_repin_refuses_records_that_do_not_fit(self, setup):
        users, doc = setup
        record = service(setup).create({NAME: "keeps a name"})
        release_without_name(users)
        with pytest.raises(Conflict) as exc:
            ProfileService(users["owner"]).pin(doc, "prof", "2")
        assert exc.value.errors[0].startswith(f"{record.local_id} (keeps a name): ")
        doc.refresh_from_db()
        assert doc.pinned_profile_release.version == "0.1"

    def test_repin_recomputes_issues(self, setup):
        users, doc = setup
        record = service(setup).create({})
        release_without_name(users)
        ProfileService(users["owner"]).pin(doc, "prof", "2")
        assert [i["path"] for i in Resource.objects.get(local_id=record.local_id).issues] == [f"/{PART}"]


class TestDryRun:
    """WP-100: the report before a re-pin; nothing changes in a dry run."""

    def test_removed_field_lists_record_and_field(self, setup):
        users, doc = setup
        kept, named = service(setup).create({}), service(setup).create({NAME: "keeps a name"})
        release_without_name(users)
        release, report = ProfileService(users["owner"]).pin(doc, "prof", "2", dry_run=True)
        assert release.version == "2"
        assert report.as_dict()["fitting"] == 1 and report.not_fitting_total == 1
        assert report.not_fitting == [{"id": named.local_id, "label": "keeps a name", "fields": [{"en": "Name", "de": "Name"}],
                                       "errors": report.not_fitting[0]["errors"]}]
        doc.refresh_from_db()
        assert doc.pinned_profile_release.version == "0.1"
        assert Resource.objects.get(local_id=kept.local_id).issues == kept.issues

    def test_added_mandatory_field_fits_and_is_counted(self, setup):
        users, doc = setup
        service(setup).create({})
        release_without_name(users)
        ProfileService(users["owner"]).pin(doc, "prof", "2")
        prof = Project.objects.get(slug="prof")
        ProfileService(users["owner"]).update(prof, ReleaseService.get(prof, "0.1").snapshot["profile"]["fields"],
                                              ProfileService.get(prof).groups)
        ReleaseService(users["owner"]).create(prof, "3")
        doc.refresh_from_db()
        _, report = ProfileService(users["owner"]).pin(doc, "prof", "3", dry_run=True)
        assert report.fits and report.as_dict()["fitting"] == 1
        assert report.new_required == [{"label": {"en": "Name", "de": "Name"}, "records": 1}]
        _, report = ProfileService(users["owner"]).pin(doc, "prof", "3")
        doc.refresh_from_db()
        assert doc.pinned_profile_release.version == "3"

    def test_refusal_carries_the_report(self, setup):
        users, doc = setup
        service(setup).create({NAME: "keeps a name"})
        release_without_name(users)
        with pytest.raises(Conflict) as exc:
            ProfileService(users["owner"]).pin(doc, "prof", "2")
        assert exc.value.extra["report"]["not_fitting_total"] == 1

    @pytest.mark.parametrize("actor,expected", [("anonymous", 401), ("other", 404), ("editor", 403), ("owner", 200)])
    def test_api_dry_run(self, setup, actor, expected):
        users, _ = setup
        service(setup).create({NAME: "keeps a name"})
        release_without_name(users)
        response = call(client_for(actor, users), "put", "/api/projects/doc/profile/pin",
                        {"profile": "prof", "version": "2", "dry_run": True})
        assert response.status_code == expected
        if expected == 200:
            assert response.json()["report"]["not_fitting_total"] == 1
            assert Project.objects.get(slug="doc").pinned_profile_release.version == "0.1"


# --- API -----------------------------------------------------------------------------------------------
READERS = [("anonymous", 404), ("other", 404), ("viewer", 200), ("owner", 200)]
WRITERS = [("anonymous", 401), ("other", 404), ("viewer", 403), ("contributor", 403), ("editor", None), ("owner", None)]


class TestApi:
    @pytest.mark.parametrize("actor,expected", READERS)
    def test_list(self, setup, actor, expected):
        service(setup).create({NAME: "Listed"})
        response = client_for(actor, setup[0]).get("/api/projects/doc/records")
        assert response.status_code == expected
        if expected == 200:
            item = response.json()["items"][0]
            assert item["label"] == "Listed" and item["created_by"] == "editor"

    @pytest.mark.parametrize("actor,expected", READERS)
    def test_get_and_schema(self, setup, actor, expected):
        record = service(setup).create({})
        client = client_for(actor, setup[0])
        assert client.get(f"/api/projects/doc/records/{record.local_id}").status_code == expected
        response = client.get("/api/projects/doc/records/schema?kind=ui")
        assert response.status_code == expected
        if expected == 200:
            assert NAME in response.json()["ui:order"]
            assert client.get("/api/projects/doc/records/schema?kind=ui", HTTP_IF_NONE_MATCH=response["ETag"]).status_code == 304

    @pytest.mark.parametrize("actor,expected", READERS)
    def test_identifiers(self, setup, actor, expected):
        service(setup).create({OBJECTS: [{"identifier": "X878732"}]})
        response = client_for(actor, setup[0]).get(f"/api/projects/doc/records/identifiers?class={OBJ}&q=X87")
        assert response.status_code == expected
        if expected == 200:
            assert response.json() == ["X878732"]

    @pytest.mark.parametrize("actor,expected", WRITERS)
    def test_create(self, setup, actor, expected):
        response = call(client_for(actor, setup[0]), "post", "/api/projects/doc/records", {"data": {NAME: "x"}})
        assert response.status_code == (expected or 201)

    @pytest.mark.parametrize("actor,expected", WRITERS)
    def test_update_and_delete(self, setup, actor, expected):
        record = service(setup).create({})
        client = client_for(actor, setup[0])
        url = f"/api/projects/doc/records/{record.local_id}"
        loaded = client_for("editor", setup[0]).get(url).json()["updated_at"]  # as the API wrote it (ms)
        body = {"data": {NAME: "x"}, "updated_at": loaded}
        assert call(client, "put", url, body).status_code == (expected or 200)
        assert client.delete(url).status_code == (expected or 204)

    def test_stale_update_body_and_structure_error(self, setup):
        record = service(setup).create({})
        client, url = client_for("editor", setup[0]), f"/api/projects/doc/records/{record.local_id}"
        loaded = client.get(url).json()["updated_at"]  # millisecond precision, as a browser gets it
        first = call(client, "put", url, {"data": {NAME: "a"}, "updated_at": loaded})
        stale = call(client, "put", url, {"data": {NAME: "b"}, "updated_at": loaded})
        assert first.status_code == 200 and stale.status_code == 409
        assert stale.json()["current"] == {"data": {NAME: "a"}, "updated_at": first.json()["updated_at"]}
        wrong = call(client, "post", "/api/projects/doc/records", {"data": {NAME: 1}})
        assert wrong.status_code == 422 and wrong.json()["errors"][0].startswith(f"/{NAME}")

    def test_project_detail_names_the_pinned_profile(self, setup):
        body = client_for("viewer", setup[0]).get("/api/projects/doc").json()
        assert body["pinned_profile"] == {"project": "prof", "version": "0.1", "title": {"en": "Test profile"}}

    def test_unknown_record_and_bad_id(self, setup):
        client = client_for("viewer", setup[0])
        assert client.get("/api/projects/doc/records/00000000-0000-4000-8000-000000000000").status_code == 404
        assert client.get("/api/projects/doc/records/not-a-uuid").status_code in (404, 422)
