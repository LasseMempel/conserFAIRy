"""WP-027: project modes and migration, namespace/uri rules, concept scheme model + API, replacement references."""
import pytest
from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import override_settings

from core.models import Project, Resource, ResourceLink
from core.schemas.registry import expand
from core.services.errors import Conflict, Invalid
from core.services.resources import ResourceService
from core.services.schemes import ConceptSchemeService
from core.testing import ACTORS, call, client_for, expected_view, expected_write

IS_REPLACED_BY = expand("dcterms:isReplacedBy")
SCHEME = "/api/projects/{slug}/scheme"
VALID_SCHEME = {
    "title": {"en": "Materials", "de": "Materialien"},
    "description": {"en": "Conservation materials"},
    "license": "https://creativecommons.org/licenses/by/4.0/",
    "creator": [{"orcid": "0000-0002-1825-0097", "name": "Josiah Carberry"}, {"name": "LEIZA"}],
    "subject": {"de": ["Konservierung"], "en": ["conservation"]},
    "comment": {"en": ["Draft"]},
}


# --- migration ---------------------------------------------------------------
@pytest.mark.django_db(transaction=True)
def test_migration_converts_origins_and_replaced_by():
    executor = MigrationExecutor(connection)
    executor.migrate([("core", "0002_resources_links")])
    old = executor.loader.project_state([("core", "0002_resources_links")]).apps
    OldProject, OldResource = old.get_model("core", "Project"), old.get_model("core", "Resource")
    native = OldProject.objects.create(slug="nat", kind="vocabulary", origin="native", title={"en": "n"})
    OldProject.objects.create(slug="upl", kind="vocabulary", origin="uploaded", title={"en": "u"})
    new = OldResource.objects.create(project=native, type="t", local_id="BBBBBB")
    OldResource.objects.create(project=native, type="t", local_id="AAAAAA", status="deprecated", replaced_by=new)

    executor = MigrationExecutor(connection)
    executor.loader.build_graph()
    executor.migrate(executor.loader.graph.leaf_nodes())

    assert dict(Project.objects.values_list("slug", "origin")) == {"nat": "new", "upl": "frozen"}
    deprecated = Resource.objects.get(local_id="AAAAAA")
    assert deprecated.replaced_by == {"ref": "BBBBBB"}
    link = ResourceLink.objects.get(source=deprecated)
    assert (link.property, link.target.local_id, link.target_uri) == (IS_REPLACED_BY, "BBBBBB", "")


# --- namespace and project URI (Q24) ------------------------------------------
class TestNamespace:
    def create(self, users, actor="other", **fields):
        body = {"slug": "own-ns", "kind": "vocabulary", "title": {"en": "x"}, **fields}
        return call(client_for(actor, users), "post", "/api/projects", body)

    def test_create_with_own_namespace_and_uri(self, world):
        users, _ = world
        response = self.create(users, namespace="https://own.org/voc/", uri="https://own.org/voc")
        assert response.status_code == 201, response.content
        body = response.json()
        assert (body["namespace"], body["effective_namespace"]) == ("https://own.org/voc/", "https://own.org/voc/")
        assert body["effective_uri"] == "https://own.org/voc"
        assert body["origin"] == "new"

    def test_origin_is_not_writable(self, world):
        users, _ = world
        assert self.create(users, origin="frozen").json()["origin"] == "new"

    @override_settings(BASE_URI="https://w3id.example/cf/")
    def test_defaults_are_derived(self, world):
        users, _ = world
        body = self.create(users).json()
        assert (body["namespace"], body["uri"]) == (None, None)
        assert body["effective_namespace"] == "https://w3id.example/cf/own-ns/"
        assert body["effective_uri"] == "https://w3id.example/cf/own-ns"

    @pytest.mark.parametrize("fields", [
        {"namespace": "https://own.org/voc"},  # no trailing / or #
        {"namespace": "ftp://own.org/voc/"},
        {"namespace": "https://www.w3id.org/conserfairy/other/"},  # another project's platform namespace
        {"uri": "https://www.w3id.org/conserfairy/other"},
    ])
    def test_invalid_values_are_rejected(self, world, fields):
        users, _ = world
        with override_settings(BASE_URI="https://www.w3id.org/conserfairy/"):
            assert self.create(users, **fields).status_code == 422

    @pytest.mark.parametrize("visibility", ["private", "public"])
    @pytest.mark.parametrize("actor", ACTORS)
    def test_update_is_owner_only(self, world, actor, visibility):
        users, projects = world
        response = call(client_for(actor, users), "patch", f"/api/projects/{projects[visibility].slug}",
                        {"namespace": "https://own.org/v#"})
        assert response.status_code == expected_write(actor, visibility, 200, ("owner",)), response.content

    def test_empty_string_clears_the_stored_namespace(self, world):
        users, projects = world
        Project.objects.filter(pk=projects["private"].pk).update(namespace="https://own.org/v/")
        response = call(client_for("owner", users), "patch", "/api/projects/private-vocab", {"namespace": ""})
        assert response.json()["namespace"] is None

    def test_no_change_after_first_release(self, world):
        users, projects = world
        Project.objects.filter(pk=projects["private"].pk).update(status="released")
        for field, value in (("namespace", "https://own.org/v/"), ("uri", "https://own.org/v")):
            response = call(client_for("owner", users), "patch", "/api/projects/private-vocab", {field: value})
            assert response.status_code == 409, field

    def test_namespace_locked_once_minted_resources_exist(self, world):
        users, projects = world
        ResourceService(projects["private"]).bulk_create([("skos:Concept", "https://x.org/1", {"prefLabel": {"de": "x"}})])
        owner = client_for("owner", users)
        assert call(owner, "patch", "/api/projects/private-vocab", {"namespace": "https://own.org/a/"}).status_code == 200
        ResourceService(projects["private"]).create("skos:Concept", None, {"prefLabel": {"de": "y"}})
        assert call(owner, "patch", "/api/projects/private-vocab", {"namespace": "https://own.org/b/"}).status_code == 409
        assert call(owner, "patch", "/api/projects/private-vocab", {"uri": "https://own.org/b"}).status_code == 200


# --- concept scheme --------------------------------------------------------------
@pytest.mark.parametrize("visibility", ["private", "public"])
@pytest.mark.parametrize("actor", ACTORS)
def test_scheme_view_matrix(world, actor, visibility):
    users, projects = world
    response = call(client_for(actor, users), "get", SCHEME.format(slug=projects[visibility].slug))
    assert response.status_code == expected_view(actor, visibility), response.content


@pytest.mark.parametrize("visibility", ["private", "public"])
@pytest.mark.parametrize("actor", ACTORS)
def test_scheme_update_matrix(world, actor, visibility):
    users, projects = world
    response = call(client_for(actor, users), "put", SCHEME.format(slug=projects[visibility].slug), VALID_SCHEME)
    assert response.status_code == expected_write(actor, visibility, 200, ("owner",)), response.content


class TestScheme:
    def test_round_trip_and_storage(self, world):
        users, projects = world
        owner = client_for("owner", users)
        assert call(owner, "put", SCHEME.format(slug="private-vocab"), VALID_SCHEME).json() == VALID_SCHEME
        assert call(owner, "get", SCHEME.format(slug="private-vocab")).json() == VALID_SCHEME
        project = Project.objects.get(slug="private-vocab")
        assert project.title == VALID_SCHEME["title"] and project.license == VALID_SCHEME["license"]
        assert set(project.metadata) == {"creator", "subject", "comment"}
        assert project.revision == projects["private"].revision + 1

    def test_put_replaces_and_clears_omitted_fields(self, world):
        users, _ = world
        owner = client_for("owner", users)
        call(owner, "put", SCHEME.format(slug="private-vocab"), VALID_SCHEME)
        body = call(owner, "put", SCHEME.format(slug="private-vocab"), {"title": {"en": "Only"}}).json()
        assert body == {"title": {"en": "Only"}}
        assert Project.objects.get(slug="private-vocab").license == ""

    @pytest.mark.parametrize("payload", [
        {**VALID_SCHEME, "title": {"english": "x"}},  # invalid language map
        {**VALID_SCHEME, "unknown": "x"},  # unknown field
        {**VALID_SCHEME, "title": {"en": " "}},
        {**VALID_SCHEME, "creator": [{"orcid": "1234", "name": "x"}]},
        {**VALID_SCHEME, "hasTopConcept": ["https://x.org/1"]},  # derived, not writable
        {"description": {"en": "no title"}},
    ])
    def test_invalid_payload_returns_422(self, world, payload):
        users, _ = world
        assert call(client_for("owner", users), "put", SCHEME.format(slug="private-vocab"), payload).status_code == 422

    def test_only_vocabulary_projects_have_a_scheme(self, world):
        users, _ = world
        owner = client_for("owner", users)
        slug = call(owner, "post", "/api/projects", {"slug": "onto", "kind": "ontology", "title": {"en": "o"}}).json()["slug"]
        assert call(owner, "get", SCHEME.format(slug=slug)).status_code == 404
        assert call(owner, "put", SCHEME.format(slug=slug), VALID_SCHEME).status_code == 404

    def test_frozen_scheme_is_read_only(self, world):
        users, projects = world
        Project.objects.filter(pk=projects["private"].pk).update(origin="frozen")
        assert call(client_for("owner", users), "put", SCHEME.format(slug="private-vocab"), VALID_SCHEME).status_code == 409

    def test_concept_scheme_is_not_a_resource_type(self, world):
        _, projects = world
        with pytest.raises(Invalid):
            ResourceService(projects["private"]).create("skos:ConceptScheme", None, {"title": {"en": "x"}})

    def test_registry_lists_scheme_properties(self, world):
        users, _ = world
        props = {p["name"]: p for p in client_for("anonymous", users).get("/api/registry/skos:ConceptScheme").json()}
        assert props["creator"]["kind"] == "agent" and props["hasTopConcept"]["derived"] is True

    def test_derived_in_scheme_and_top_concepts(self, world):
        _, projects = world
        service = ResourceService(projects["private"])
        service.create("skos:Concept", "AAAAAA", {"prefLabel": {"de": "A"}})
        service.create("skos:Concept", "BBBBBB", {"prefLabel": {"de": "B"}, "broader": {"ref": "AAAAAA"}})
        schemes = ConceptSchemeService()
        assert sorted(schemes.in_scheme(projects["private"]).values_list("local_id", flat=True)) == ["AAAAAA", "BBBBBB"]
        assert list(schemes.top_concepts(projects["private"]).values_list("local_id", flat=True)) == ["AAAAAA"]


# --- replacement references ---------------------------------------------------------
class TestReplacedBy:
    @pytest.fixture
    def service(self, world):
        _, projects = world
        service = ResourceService(projects["private"])
        service.create("skos:Concept", "AAAAAA", {"prefLabel": {"de": "A"}})
        service.create("skos:Concept", "BBBBBB", {"prefLabel": {"de": "B"}})
        return service

    def test_external_uri_is_stored_as_link(self, service):
        resource = service.deprecate("AAAAAA", {"uri": "https://example.org/x"})
        assert resource.replaced_by == {"uri": "https://example.org/x"}
        link = ResourceLink.objects.get(source=resource)
        assert (link.property, link.target_id, link.target_uri) == (IS_REPLACED_BY, None, "https://example.org/x")

    def test_internal_replacement_blocks_deleting_the_replacement(self, service):
        service.deprecate("AAAAAA", {"ref": "BBBBBB"})
        with pytest.raises(Conflict):
            service.delete("BBBBBB")

    def test_link_survives_a_data_update(self, service):
        service.deprecate("AAAAAA", {"ref": "BBBBBB"})
        resource = service.update("AAAAAA", {"prefLabel": {"de": "A2"}})
        assert ResourceLink.objects.filter(source=resource, property=IS_REPLACED_BY).count() == 1

    @pytest.mark.parametrize("ref", [{"ref": "AAAAAA"}, {"ref": "ZZZZZZ"}])
    def test_self_or_unknown_replacement_is_rejected(self, service, ref):
        with pytest.raises(Invalid):
            service.deprecate("AAAAAA", ref)
        assert Resource.objects.get(local_id="AAAAAA", project=service.project).status == "active"

    def test_api_accepts_and_returns_the_reference(self, world, service):
        users, _ = world
        url = "/api/projects/private-vocab/resources/item/deprecate?local_id=AAAAAA"
        base = Resource.objects.get(project__slug="private-vocab", local_id="AAAAAA").updated_at.isoformat()
        body = call(client_for("editor", users), "post", url, {"replaced_by": {"uri": "https://example.org/x"}, "updated_at": base}).json()
        assert body["replaced_by"] == {"uri": "https://example.org/x"} and body["status"] == "deprecated"
        bad = call(client_for("editor", users), "post", url, {"replaced_by": {"ref": "B", "uri": "https://x.org"}, "updated_at": base})
        assert bad.status_code == 422
