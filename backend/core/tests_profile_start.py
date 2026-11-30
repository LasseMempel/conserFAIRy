"""WP-112: start an empty form (POST /profile), the classes of a release, the designer's 404 code and the empty-form release guard."""

import pytest

from core.models import Membership, Profile, Project
from core.services.importers.ontology import OntologyImportService
from core.services.projects import ProjectService
from core.services.releases import ReleaseService
from core.testing import ACTORS, call, client_for
from core.testing.profiles import DOMAIN_ONTOLOGY, EX, first_form, import_profile

URL = "/api/projects/form/profile"
BODY = {"ontology": "onto", "version": "1.0", "class": EX + "Doc"}


@pytest.fixture(autouse=True)
def _offline(no_network):
    """Parsers never fetch (ADR-0018)."""


@pytest.fixture
def setup(world):
    """A public data model `onto` (release 1.0) and a private profile project `form` without a form, with every member role."""
    users, _ = world
    OntologyImportService(users["owner"]).run(
        DOMAIN_ONTOLOGY.encode(), "o.ttl", "onto", "continued", visibility="public", addresses="file"
    )
    form = ProjectService(users["owner"]).create({"slug": "form", "kind": "profile", "title": {"en": "Form"}})
    for role in ("viewer", "contributor", "editor"):
        Membership.objects.create(project=form, user=users[role], role=role)
    return users, form


def start(users, actor: str = "editor", body: dict = BODY, **changes):
    return call(client_for(actor, users), "post", URL, {**body, **changes})


class TestStart:
    def test_editor_starts_an_empty_form(self, setup):
        users, form = setup
        response = start(users)
        assert response.status_code == 201, response.content
        body = response.json()
        assert "default_class" not in body
        assert (body["ontology"], body["class_forms"]) == (
            {"project": "onto", "version": "1.0"},
            [
                {
                    "class": EX + "Doc",
                    "fields": [],
                    "groups": [],
                    "vocabulary_defaults": [],
                }
            ],
        )
        form.refresh_from_db()
        assert body["revision"] == form.revision
        assert client_for("viewer", users).get(URL).json()["class_forms"][0]["fields"] == []

    @pytest.mark.parametrize("actor", ACTORS)
    def test_only_editors_and_owners(self, setup, actor):
        users, _ = setup
        expected = {"anonymous": 401, "other": 404, "viewer": 403, "contributor": 403}.get(actor, 201)
        assert start(users, actor).status_code == expected
        assert Profile.objects.filter(project__slug="form").exists() == (expected == 201)

    def test_second_start_is_a_conflict(self, setup):
        users, _ = setup
        assert start(users).status_code == 201
        response = start(users, body={**BODY, "class": EX + "Part"})
        assert (response.status_code, response.json()["code"]) == (409, "profile.exists")
        assert [f["class"] for f in Profile.objects.get(project__slug="form").class_forms] == [EX + "Doc"]

    def test_imported_profile_already_has_one(self, setup):
        users, _ = setup
        import_profile(users["owner"], slug="prof", mode="continued")
        response = call(client_for("owner", users), "post", "/api/projects/prof/profile", BODY)
        assert (response.status_code, response.json()["code"]) == (409, "profile.exists")

    def test_vocabulary_project_is_refused(self, setup):
        users, _ = setup
        response = call(client_for("owner", users), "post", "/api/projects/private-vocab/profile", BODY)
        assert (response.status_code, response.json()["code"]) == (422, "profile.not_profile")

    @pytest.mark.parametrize("cls", [EX + "nothing", EX + "name", "https://example.org/other/Doc"])
    def test_class_must_be_a_class_of_the_release(self, setup, cls):
        users, _ = setup
        response = start(users, body={**BODY, "class": cls})
        assert (response.status_code, response.json()["code"]) == (422, "profile.class_unknown")
        assert not Profile.objects.filter(project__slug="form").exists()

    @pytest.mark.parametrize("cls", ["not an iri", "javascript:alert(1)", "https://example.org/" + "a" * 2100])
    def test_class_must_be_an_http_iri(self, setup, cls):
        users, _ = setup
        assert start(users, body={**BODY, "class": cls}).status_code == 422

    def test_the_old_default_class_key_is_refused(self, setup):  # WP-172
        users, _ = setup
        response = start(users, body={"ontology": "onto", "version": "1.0", "default_class": EX + "Doc"})
        assert response.status_code == 422
        assert not Profile.objects.filter(project__slug="form").exists()

    def test_unknown_release_and_vocabulary_as_data_model(self, setup):
        users, _ = setup
        assert start(users, version="9.9").json()["code"] == "release.not_found"
        ProjectService(users["owner"]).create(
            {"slug": "voc", "kind": "vocabulary", "title": {"en": "V"}, "visibility": "public"}
        )
        ReleaseService(users["owner"]).create(Project.objects.get(slug="voc"), "1")
        response = start(users, ontology="voc", version="1")
        assert (response.status_code, response.json()["code"]) == (422, "profile.ontology_kind")

    def test_private_data_model_of_another_user_is_refused(self, setup):
        users, _ = setup
        Project.objects.filter(slug="onto").update(visibility="private")
        response = start(users)  # the editor of the form is no member of the data model
        assert (response.status_code, response.json()["code"]) == (404, "project.not_found")
        assert not Profile.objects.filter(project__slug="form").exists()
        assert start(users, "owner").status_code == 201  # the owner of both may


class TestDesignerWithoutForm:
    def test_profile_project_without_form_answers_profile_missing(self, setup):
        users, _ = setup
        response = client_for("viewer", users).get(URL)
        assert (response.status_code, response.json()["code"]) == (404, "profile.missing")

    def test_other_kinds_keep_not_profile(self, setup):
        users, _ = setup
        response = client_for("owner", users).get("/api/projects/private-vocab/profile")
        assert (response.status_code, response.json()["code"]) == (404, "profile.not_profile")

    def test_project_detail_renders_without_form(self, setup):
        users, _ = setup
        assert client_for("viewer", users).get("/api/projects/form").status_code == 200
        assert client_for("viewer", users).get("/api/projects?kind=profile").status_code == 200


class TestReleaseClasses:
    URL = "/api/projects/onto/releases/1.0/classes"

    def test_classes_by_label_with_definitions(self, setup):
        users, _ = setup
        classes = client_for("anonymous", users).get(self.URL).json()
        assert [c["uri"] for c in classes] == [
            EX + n for n in ("Doc", "Obj", "Part", "Sample", "SubSample", "Thing")
        ]  # no label: local name
        assert [classes[i]["label"] for i in (2, 5)] == [{"en": "Part"}, {"en": "Thing"}]

    def test_private_data_model(self, setup):
        users, _ = setup
        Project.objects.filter(slug="onto").update(visibility="private")
        assert client_for("other", users).get(self.URL).status_code == 404
        assert client_for("anonymous", users).get(self.URL).status_code == 404
        assert client_for("owner", users).get(self.URL).status_code == 200

    def test_unknown_release(self, setup):
        users, _ = setup
        assert client_for("owner", users).get("/api/projects/onto/releases/9.9/classes").status_code == 404


class TestPublishEmptyForm:
    def test_empty_form_cannot_be_published(self, setup):
        users, _ = setup
        client = client_for("editor", users)
        assert call(client, "post", "/api/projects/form/releases", {"version": "1"}).json()["code"] == "profile.empty"
        assert start(users).status_code == 201
        response = call(client, "post", "/api/projects/form/releases", {"version": "1"})
        assert (response.status_code, response.json()["code"]) == (409, "profile.empty")

    def test_form_with_a_field_can_be_published(self, setup):
        users, _ = setup
        start(users)
        profile = Profile.objects.get(project__slug="form")
        field = {"path": [{"property": EX + "name"}], "value_kind": "text", "widget": "text", "order": 1}
        Profile.objects.filter(pk=profile.pk).update(class_forms=[{**first_form(profile), "fields": [field]}])
        assert (
            call(client_for("editor", users), "post", "/api/projects/form/releases", {"version": "1"}).status_code
            == 201
        )
