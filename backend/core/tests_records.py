"""Records of documentation projects (WP-024): service rules, pin re-validation, identifier suggestions, API permissions."""

import pytest

from core.models import Project, Resource
from core.services.errors import Conflict, Invalid, NotFound
from core.services.identifiers import STRICT
from core.services.profiles import ProfileService
from core.services.records import RecordService
from core.services.releases import ReleaseService
from core.testing import call, client_for
from core.testing.profiles import first_form, set_fields
from core.testing.records import DOC, NAME, OBJ, OBJECTS, PART, READERS, WRITERS, release_without_name


@pytest.fixture(autouse=True)
def _offline(no_network):
    """Parsers never fetch (ADR-0018)."""


def service(setup, actor="editor") -> RecordService:
    users, doc = setup
    doc.refresh_from_db()
    return RecordService(doc, users[actor])


class TestService:
    def test_needs_a_pinned_profile(self, setup):
        users, _ = setup
        doc = Project.objects.create(slug="unpinned", kind="documentation", title={"en": "x"})
        with pytest.raises(Conflict):
            RecordService(doc, users["owner"]).create({}, DOC)

    def test_only_documentation_projects(self, setup):
        users, _ = setup
        with pytest.raises(NotFound):
            RecordService(Project.objects.get(slug="prof"), users["owner"])

    def test_empty_record_saves_with_warnings(self, setup):
        record = service(setup).create({}, DOC)
        assert record.type == "https://example.org/onto/Doc" and STRICT.fullmatch(record.local_id)
        assert sorted((i["path"], i["level"]) for i in record.issues) == [
            (f"/{PART}", "violation"),
            (f"/{NAME}", "violation"),
        ]

    def test_structure_error_is_rejected(self, setup):
        with pytest.raises(Invalid) as exc:
            service(setup).create({NAME: 42}, DOC)
        assert exc.value.errors[0].startswith(f"/{NAME}")
        assert not Resource.objects.filter(project=setup[1]).exists()

    def test_reference_ids_have_a_length_limit(self, setup):  # ADR-0018 (review WP-024)
        with pytest.raises(Invalid):
            service(setup).create({OBJECTS: [{"ref": "x" * 2001}]}, DOC)

    def test_control_characters_are_rejected(self, setup):
        with pytest.raises(Invalid):
            service(setup).create({NAME: "bad\x00name"}, DOC)

    def test_update_removes_the_warning_and_bumps_the_revision(self, setup):
        records = service(setup)
        record = records.create({}, DOC)
        revision = Project.objects.get(slug="doc").revision
        updated = records.update(record.local_id, {NAME: "Record 1"}, record.updated_at)
        assert [i["path"] for i in updated.issues] == [f"/{PART}"]
        assert records.names().name(updated) == "Record 1"
        assert Project.objects.get(slug="doc").revision == revision + 1

    def test_stale_update_returns_the_current_record(self, setup):
        records = service(setup)
        record = records.create({}, DOC)
        loaded = record.updated_at
        records.update(record.local_id, {NAME: "first"}, loaded)
        with pytest.raises(Conflict) as exc:
            records.update(record.local_id, {NAME: "second"}, loaded)
        assert exc.value.extra["current"]["data"] == {NAME: "first"}
        assert Resource.objects.get(local_id=record.local_id).data == {NAME: "first"}
        assert records.update(record.local_id, {NAME: "third"}, exc.value.extra["current"]["updated_at"]).data == {
            NAME: "third"
        }

    def test_released_records_cannot_be_deleted(self, setup):
        users, doc = setup
        records = service(setup)
        kept, gone = records.create({}, DOC), records.create({}, DOC)
        records.delete(gone.local_id)
        ReleaseService(users["owner"]).create(doc, "1")
        with pytest.raises(Conflict):
            records.delete(kept.local_id)

    def test_identifier_reference_is_info(self, setup):
        record = service(setup).create(
            {NAME: "n", OBJECTS: [{"identifier": "X878732"}, {"uri": "https://example.org/o/1"}]}, DOC
        )
        assert {
            "path": f"/{OBJECTS}/0",
            "level": "warning",
            "code": "reference.identifier",
            "message": "issues.reference_identifier",
        } in record.issues

    def test_identifier_suggestions(self, setup):
        records = service(setup)
        records.create({OBJECTS: [{"identifier": "X878732"}, {"identifier": "Y-1"}]}, DOC)
        records.create({OBJECTS: [{"identifier": "X878799"}]}, DOC)
        assert records.identifiers(OBJ, "x8787") == ["X878732", "X878799"]
        assert records.identifiers(OBJ, "X878733")[0] == "X878732"  # fuzzy: one character off
        assert records.identifiers("https://example.org/onto/Other", "x8787") == []
        assert records.identifiers(OBJ, "100%") == []  # LIKE wildcards are escaped

    def test_records_filter_by_issue_level(self, setup):
        records = service(setup)
        violated = records.create({}, DOC)
        warned = records.create({NAME: "n", PART: {}, OBJECTS: [{"identifier": "A"}]}, DOC)
        clean = records.create({NAME: "n", PART: {}}, DOC)

        def ids(level):
            return {r.local_id for r in records.records(level)}

        assert ids("violation") == {violated.local_id}
        assert ids("warning") == {warned.local_id}  # warnings only
        assert ids("none") == {clean.local_id}


class TestPin:
    def test_repin_refuses_records_that_do_not_fit(self, setup):
        users, doc = setup
        record = service(setup).create({NAME: "keeps a name"}, DOC)
        release_without_name(users)
        with pytest.raises(Conflict) as exc:
            ProfileService(users["owner"]).pin(doc, "prof", "2")
        assert exc.value.errors[0].startswith(f"{record.local_id} (keeps a name): ")
        doc.refresh_from_db()
        assert doc.pinned_profile_release.version == "0.1"

    def test_repin_recomputes_issues(self, setup):
        users, doc = setup
        record = service(setup).create({}, DOC)
        release_without_name(users)
        ProfileService(users["owner"]).pin(doc, "prof", "2")
        assert [i["path"] for i in Resource.objects.get(local_id=record.local_id).issues] == [f"/{PART}"]


class TestDryRun:
    """WP-100: the report before a re-pin; nothing changes in a dry run."""

    def test_removed_field_lists_record_and_field(self, setup):
        users, doc = setup
        kept, named = service(setup).create({}, DOC), service(setup).create({NAME: "keeps a name"}, DOC)
        release_without_name(users)
        release, report = ProfileService(users["owner"]).pin(doc, "prof", "2", dry_run=True)
        assert release.version == "2"
        assert report.as_dict()["fitting"] == 1 and report.not_fitting_total == 1
        assert report.not_fitting == [
            {
                "id": named.local_id,
                "label": "keeps a name",
                "fields": [{"en": "Name", "de": "Name"}],
                "errors": report.not_fitting[0]["errors"],
            }
        ]
        doc.refresh_from_db()
        assert doc.pinned_profile_release.version == "0.1"
        assert Resource.objects.get(local_id=kept.local_id).issues == kept.issues

    def test_added_mandatory_field_fits_and_is_counted(self, setup):
        users, doc = setup
        service(setup).create({}, DOC)
        release_without_name(users)
        ProfileService(users["owner"]).pin(doc, "prof", "2")
        prof = Project.objects.get(slug="prof")
        set_fields(
            users["owner"],
            prof,
            ReleaseService.get(prof, "0.1").snapshot["profile"]["class_forms"][0]["fields"],
            first_form(ProfileService.get(prof))["groups"],
        )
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
        service(setup).create({NAME: "keeps a name"}, DOC)
        release_without_name(users)
        with pytest.raises(Conflict) as exc:
            ProfileService(users["owner"]).pin(doc, "prof", "2")
        assert exc.value.extra["report"]["not_fitting_total"] == 1

    @pytest.mark.parametrize("actor,expected", [("anonymous", 401), ("other", 404), ("editor", 403), ("owner", 200)])
    def test_api_dry_run(self, setup, actor, expected):
        users, _ = setup
        service(setup).create({NAME: "keeps a name"}, DOC)
        release_without_name(users)
        response = call(
            client_for(actor, users),
            "put",
            "/api/projects/doc/profile/pin",
            {"profile": "prof", "version": "2", "dry_run": True},
        )
        assert response.status_code == expected
        if expected == 200:
            assert response.json()["report"]["not_fitting_total"] == 1
            assert Project.objects.get(slug="doc").pinned_profile_release.version == "0.1"


# --- API -----------------------------------------------------------------------------------------------


class TestApi:
    @pytest.mark.parametrize("actor,expected", READERS)
    def test_list(self, setup, actor, expected):
        service(setup).create({NAME: "Listed"}, DOC)
        response = client_for(actor, setup[0]).get("/api/projects/doc/records")
        assert response.status_code == expected
        if expected == 200:
            item = response.json()["items"][0]
            assert item["label"] == "Listed" and item["created_by"] == "editor"

    @pytest.mark.parametrize("actor,expected", READERS)
    def test_get_and_schema(self, setup, actor, expected):
        record = service(setup).create({}, DOC)
        client = client_for(actor, setup[0])
        assert client.get(f"/api/projects/doc/records/{record.local_id}").status_code == expected
        schema = "/api/projects/doc/records/schema"
        response = client.get(schema, {"kind": "ui", "class": DOC})
        assert response.status_code == expected
        if expected == 200:
            assert NAME in response.json()["ui:order"]
            fresh = client.get(schema, {"kind": "ui", "class": DOC}, HTTP_IF_NONE_MATCH=response["ETag"])
            assert fresh.status_code == 304
            missing = client.get(schema, {"kind": "ui"})  # no start page (WP-172): the class is required
            assert (missing.status_code, missing.json()["code"]) == (422, "record.class_unknown")

    @pytest.mark.parametrize("actor,expected", READERS)
    def test_identifiers(self, setup, actor, expected):
        service(setup).create({OBJECTS: [{"identifier": "X878732"}]}, DOC)
        response = client_for(actor, setup[0]).get(f"/api/projects/doc/records/identifiers?class={OBJ}&q=X87")
        assert response.status_code == expected
        if expected == 200:
            assert response.json() == ["X878732"]

    @pytest.mark.parametrize("actor,expected", WRITERS)
    def test_create(self, setup, actor, expected):
        client = client_for(actor, setup[0])
        response = call(client, "post", "/api/projects/doc/records", {"data": {NAME: "x"}, "class": DOC})
        assert response.status_code == (expected or 201)
        if expected is None:  # no start page (WP-172): a record without class names none
            missing = call(client, "post", "/api/projects/doc/records", {"data": {NAME: "x"}})
            assert (missing.status_code, missing.json()["code"]) == (422, "record.class_unknown")

    @pytest.mark.parametrize("actor,expected", WRITERS)
    def test_update_and_delete(self, setup, actor, expected):
        record = service(setup).create({}, DOC)
        client = client_for(actor, setup[0])
        url = f"/api/projects/doc/records/{record.local_id}"
        loaded = client_for("editor", setup[0]).get(url).json()["updated_at"]  # as the API wrote it (ms)
        body = {"data": {NAME: "x"}, "updated_at": loaded}
        assert call(client, "put", url, body).status_code == (expected or 200)
        assert client.delete(url).status_code == (expected or 204)

    def test_stale_update_body_and_structure_error(self, setup):
        record = service(setup).create({}, DOC)
        client, url = client_for("editor", setup[0]), f"/api/projects/doc/records/{record.local_id}"
        loaded = client.get(url).json()["updated_at"]  # millisecond precision, as a browser gets it
        first = call(client, "put", url, {"data": {NAME: "a"}, "updated_at": loaded})
        stale = call(client, "put", url, {"data": {NAME: "b"}, "updated_at": loaded})
        assert first.status_code == 200 and stale.status_code == 409
        assert stale.json()["current"] == {"data": {NAME: "a"}, "updated_at": first.json()["updated_at"]}
        wrong = call(client, "post", "/api/projects/doc/records", {"data": {NAME: 1}, "class": DOC})
        assert wrong.status_code == 422 and wrong.json()["errors"][0].startswith(f"/{NAME}")

    def test_project_detail_names_the_pinned_profile(self, setup):
        body = client_for("viewer", setup[0]).get("/api/projects/doc").json()
        pinned = body["pinned_profile"]
        assert {key: pinned[key] for key in ("project", "version", "title")} == {
            "project": "prof",
            "version": "0.1",
            "title": {"en": "Test profile"},
        }
        assert [form["uri"] for form in pinned["class_forms"]] == list(service(setup).profile().forms)

    def test_unknown_record_and_bad_id(self, setup):
        client = client_for("viewer", setup[0])
        assert client.get("/api/projects/doc/records/K7P2QX").status_code == 404
        assert client.get("/api/projects/doc/records/doc/K7P2QX").status_code == 404
        assert client.get("/api/projects/doc/records/not-a-notation").status_code in (404, 422)
