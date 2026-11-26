"""WP-053 (ADR-0020, ADR-0025 B3): an ontology built in the app on releases of other ontologies, with read-only copies."""

from urllib.parse import quote

import pytest

from core.models import Project, Resource, ResourceLink
from core.services.errors import Conflict, Invalid, NotFound
from core.services.ontology_reuse import OntologyReuseService
from core.services.projects import ProjectService
from core.services.releases import ReleaseService
from core.services.resources import ResourceService
from core.testing import call, client_for, expected_write
from core.testing.locks import second_waits

CRM = "http://www.cidoc-crm.org/cidoc-crm/"
E1, E18, E19, E22, E24, E55, P2 = (CRM + n for n in ("E1", "E18", "E19", "E22", "E24", "E55", "P2"))
E22_TREE = {E22, E19, E24, E18, E1}
EDITORS = ("editor", "owner")
ACTORS = ["anonymous", "other", "viewer", "contributor", "editor", "owner", "superuser"]


def cls(uri: str, *parents: str) -> tuple[str, str, dict]:
    data = {"label": {"en": uri.rsplit("/", 1)[-1]}}
    if parents:
        data["subClassOf"] = [{"ref": p} for p in parents]
    return "owl:Class", uri, data


def ontology_release(user, slug: str, items: list, visibility: str = "public", version: str = "1") -> Project:
    """A frozen ontology with kept URIs and its base release."""
    project = ProjectService(user).create(
        {"slug": slug, "kind": "ontology", "title": {"en": slug}, "visibility": visibility, "origin": "frozen"}
    )
    ResourceService(project, user).bulk_create(items)
    ReleaseService(user).create_base(project, version)
    return project


def reusing(users, slug: str, visibility: str = "private", builds_on=(("crm", "1"),)) -> Project:
    project = ProjectService(users["owner"]).create(
        {
            "slug": slug,
            "kind": "ontology",
            "title": {"en": slug},
            "visibility": visibility,
            "builds_on": [{"project": p, "version": v} for p, v in builds_on],
        }
    )
    for role in ("viewer", "contributor", "editor"):
        project.memberships.create(user=users[role], role=role)
    return project


@pytest.fixture
def crm(world):
    users, _ = world
    items = [
        cls(E1),
        cls(E18, E1),
        cls(E19, E18),
        cls(E24, E18),
        cls(E22, E19, E24),
        cls(E55, E1),
        ("owl:ObjectProperty", P2, {"label": {"en": "has type"}, "domain": [{"ref": E1}], "range": [{"ref": E55}]}),
    ]
    ontology_release(users["target"], "crm", items)
    return users


@pytest.fixture
def app(crm):
    users = crm
    return users, reusing(users, "app"), ReleaseService.get(Project.objects.get(slug="crm"), "1")


def local_ids(project: Project) -> set[str]:
    return set(Resource.objects.filter(project=project).values_list("local_id", flat=True))


def elements_url(slug: str, imported: str = "crm") -> str:
    return f"/api/projects/{slug}/imports/{imported}/elements"


class TestService:
    def test_create_builds_on_a_release_and_adding_e22_brings_its_superclasses(self, app):
        users, project, release = app
        assert project.origin == Project.Origin.NEW  # building on others no longer depends on the origin (WP-206 D2)
        assert list(project.imports.all()) == [release]
        added = OntologyReuseService(project, users["editor"]).add_elements(release, [E22])
        assert {r.local_id for r in added} == local_ids(project) == E22_TREE
        e22 = Resource.objects.get(project=project, local_id=E22)
        assert e22.data["subClassOf"] == [{"ref": E19}, {"ref": E24}]
        targets = set(ResourceLink.objects.filter(source=e22).values_list("target__project__slug", "target__local_id"))
        assert targets == {("app", E19), ("app", E24)}

    def test_a_property_takes_nothing_extra_and_links_to_copies_already_taken(self, app):
        users, project, release = app
        service = OntologyReuseService(project, users["editor"])
        service.add_elements(release, [E22])
        assert {r.local_id for r in service.add_elements(release, [P2])} == {P2}
        data = Resource.objects.get(project=project, local_id=P2).data
        assert data["domain"] == [{"ref": E1}] and data["range"] == [{"uri": E55}]
        assert service.add_elements(release, [E22, P2]) == []  # already taken: skipped

    def test_unknown_elements_are_refused(self, app):
        users, project, release = app
        with pytest.raises(Invalid) as exc:
            OntologyReuseService(project, users["editor"]).add_elements(release, ["https://example.org/x", E22])
        assert exc.value.code == "reuse.elements_unknown" and exc.value.errors == ["https://example.org/x"]
        assert local_ids(project) == set()

    def test_references_block_removal_of_copies_and_of_the_import(self, app):
        users, project, release = app
        service = OntologyReuseService(project, users["editor"])
        service.add_elements(release, [E22])
        with pytest.raises(Conflict) as exc:
            service.remove_element(release, E18)  # the copies E19 and E24 extend it
        assert exc.value.code == "resource.referenced"
        with pytest.raises(Conflict) as exc:
            service.remove_import(release)
        assert exc.value.code == "reuse.import_in_use" and exc.value.params == {"count": 5}
        for uri in (E22, E19, E24, E18, E1):
            service.remove_element(release, uri)
        service.remove_import(release)
        assert not project.imports.exists()

    def test_frozen_ontologies_and_other_kinds_build_on_nothing(self, app):
        users, _, release = app
        for kind, origin, code in (
            ("ontology", "frozen", "reuse.read_only"),
            ("vocabulary", "new", "reuse.wrong_kind"),
        ):
            target = ProjectService(users["owner"]).create(
                {"slug": f"x-{origin}", "kind": kind, "title": {"en": "x"}, "origin": origin}
            )
            with pytest.raises(Conflict) as exc:
                OntologyReuseService(target, users["owner"]).add_import(release)
            assert exc.value.code == code

    def test_an_element_of_another_release_is_not_removed_through_this_import(self, app):
        users, project, release = app
        with pytest.raises(NotFound):
            OntologyReuseService(project, users["editor"]).remove_element(release, "https://example.org/x")

    def test_minted_platform_elements_are_copied_by_full_uri(self, world):
        users, _ = world
        kur = ProjectService(users["owner"]).create(
            {"slug": "kur", "kind": "ontology", "title": {"en": "k"}, "visibility": "public"}
        )
        writer = ResourceService(kur, users["owner"])
        parent = writer.create("owl:Class", None, {"label": {"en": "A"}})
        child = writer.create("owl:Class", None, {"label": {"en": "B"}, "subClassOf": [{"ref": parent.local_id}]})
        release = ReleaseService(users["owner"]).create(kur, "1")
        project = reusing(users, "app", builds_on=[("kur", "1")])
        namespace = ReleaseService.namespace(release)
        OntologyReuseService(project, users["editor"]).add_elements(release, [namespace + child.local_id])
        assert local_ids(project) == {namespace + child.local_id, namespace + parent.local_id}
        copy = Resource.objects.get(project=project, local_id=namespace + child.local_id)
        assert copy.data["subClassOf"] == [{"ref": namespace + parent.local_id}]


@pytest.mark.django_db(transaction=True)
class TestLocks:
    def test_two_adds_of_the_same_element_run_one_after_another(self, app):
        users, project, release = app

        def add():
            return OntologyReuseService(Project.objects.get(pk=project.pk), users["editor"]).add_elements(
                release, [E22]
            )

        blocked, result = second_waits(add, add)
        assert blocked and result == []
        assert Resource.objects.filter(project=project, local_id=E22).count() == 1


class TestApi:
    def test_copies_are_read_only_and_own_subclasses_hang_below_them(self, app):
        users, project, _ = app
        client = client_for("editor", users)
        assert call(client, "post", elements_url("app"), {"uris": [E22]}).status_code == 200
        item = f"/api/projects/app/resources/item?local_id={quote(E22, safe='')}"
        read = call(client, "get", item).json()
        put = call(client, "put", item, {"data": {"label": {"en": "mine"}}, "updated_at": read["updated_at"]})
        assert put.status_code == 409 and put.json()["code"] == "resource.reused_read_only"
        own = call(
            client,
            "post",
            "/api/projects/app/resources",
            {"type": "owl:Class", "data": {"label": {"en": "Painting"}, "subClassOf": [{"ref": E22}]}},
        )
        assert own.status_code == 201, own.content
        tree = {
            n["local_id"]: n["parent"]
            for n in call(client, "get", "/api/projects/app/resources/tree?type=owl:Class").json()
        }
        assert tree[own.json()["local_id"]] == E22 and tree[E1] is None
        remove = elements_url("app") + f"?uri={quote(E22, safe='')}"
        refused = call(client, "delete", remove)
        assert refused.status_code == 409 and refused.json()["code"] == "resource.referenced"
        own_item = f"/api/projects/app/resources/item?local_id={own.json()['local_id']}"
        assert call(client, "delete", own_item).status_code == 204
        assert call(client, "delete", remove).status_code == 204
        assert E22 not in local_ids(project)

    def test_create_with_builds_on(self, crm):
        client = client_for("editor", crm)
        body = {
            "slug": "mine",
            "kind": "ontology",
            "title": {"en": "m"},
            "builds_on": [{"project": "crm", "version": "1"}],
        }
        response = call(client, "post", "/api/projects", body)
        assert response.status_code == 201 and response.json()["origin"] == "new"
        detail = call(client, "get", "/api/projects/mine").json()
        assert [(i["project"], i["version"]) for i in detail["imports"]] == [("crm", "1")]

    def test_builds_on_other_kinds_is_refused(self, crm):
        body = {
            "slug": "voc",
            "kind": "vocabulary",
            "title": {"en": "v"},
            "builds_on": [{"project": "crm", "version": "1"}],
        }
        response = call(client_for("editor", crm), "post", "/api/projects", body)
        assert response.status_code == 422 and response.json()["code"] == "project.builds_on_kind"
        assert not Project.objects.filter(slug="voc").exists()

    def test_an_unreadable_project_answers_like_a_missing_one(self, app):
        users, _, _ = app
        ontology_release(users["target"], "secret", [cls(CRM + "X1")], visibility="private")
        client = client_for("editor", users)
        hidden = call(client, "post", "/api/projects/app/imports", {"project": "secret", "version": "1"})
        missing = call(client, "post", "/api/projects/app/imports", {"project": "nothere", "version": "1"})
        assert hidden.status_code == missing.status_code == 404
        assert hidden.json() == missing.json()
        body = {
            "slug": "mine",
            "kind": "ontology",
            "title": {"en": "m"},
            "builds_on": [{"project": "secret", "version": "1"}],
        }
        created = call(client, "post", "/api/projects", body)
        assert created.status_code == 404 and created.json() == missing.json()
        assert not Project.objects.filter(slug="mine").exists()
        assert (
            call(client, "post", elements_url("app", "secret"), {"uris": [CRM + "X1"]}).json()["code"]
            == "reuse.import_not_found"
        )

    def test_only_releases_and_one_release_per_project(self, app):
        users, _, _ = app
        crm = Project.objects.get(slug="crm")
        ReleaseService(users["target"]).create_base(crm, "2")
        ProjectService(users["target"]).create(
            {"slug": "draft-onto", "kind": "ontology", "title": {"en": "d"}, "visibility": "public"}
        )
        client = client_for("editor", users)
        url = "/api/projects/app/imports"
        unreleased = call(client, "post", url, {"project": "draft-onto", "version": "1"})
        assert unreleased.status_code == 404 and unreleased.json()["code"] == "release.not_found"
        second = call(client, "post", url, {"project": "crm", "version": "2"})
        assert second.status_code == 409 and second.json()["code"] == "reuse.import_exists"
        assert (
            call(client, "post", url, {"project": "crm", "version": "1"}).status_code == 201
        )  # the same release: no change
        ReleaseService(users["owner"]).create(Project.objects.get(slug="public-vocab"), "1")
        vocab = call(client, "post", url, {"project": "public-vocab", "version": "1"})
        assert vocab.status_code == 422 and vocab.json()["code"] == "reuse.not_ontology"

    def test_imports_are_listed_for_readers_of_both_projects_only(self, app):
        users, _, _ = app
        ontology_release(users["owner"], "secret", [cls(CRM + "X1")], visibility="private")
        reusing(users, "open", visibility="public", builds_on=[("crm", "1"), ("secret", "1")])

        def listed(actor):
            return [i["project"] for i in call(client_for(actor, users), "get", "/api/projects/open").json()["imports"]]

        assert listed("owner") == ["crm", "secret"]
        assert listed("other") == listed("anonymous") == ["crm"]


class TestEveryEditableOntology:
    """ADR-0032 § 3 (WP-206): every editable ontology may build on others later, whatever its origin."""

    @pytest.mark.parametrize("origin", ["new", "continued", "reused"])
    def test_add_import_allowed_for_members_denied_for_others(self, crm, origin):
        users = crm
        reusing(users, "later", builds_on=())
        Project.objects.filter(slug="later").update(origin=origin)
        body = {"project": "crm", "version": "1"}
        denied = call(client_for("other", users), "post", "/api/projects/later/imports", body)
        assert denied.status_code == 404  # private: not even its existence
        assert call(client_for("editor", users), "post", "/api/projects/later/imports", body).status_code == 201

    def test_frozen_refuses_adding_imports(self, crm):
        users = crm
        reusing(users, "fixed", builds_on=())
        Project.objects.filter(slug="fixed").update(origin="frozen")
        body = {"project": "crm", "version": "1"}
        refused = call(client_for("editor", users), "post", "/api/projects/fixed/imports", body)
        assert refused.status_code == 409 and refused.json()["code"] == "reuse.read_only"
        assert call(client_for("other", users), "post", "/api/projects/fixed/imports", body).status_code == 404

    def test_a_new_ontology_takes_e22_read_only_its_own_classes_stay_editable(self, crm):
        users = crm
        project = reusing(users, "empty", builds_on=())
        client = client_for("editor", users)
        assert (
            call(client, "post", "/api/projects/empty/imports", {"project": "crm", "version": "1"}).status_code == 201
        )
        assert call(client, "post", elements_url("empty"), {"uris": [E22]}).status_code == 200
        service = ResourceService(project, users["editor"])
        with pytest.raises(Conflict) as exc:
            service.update(E22, {"label": {"en": "mine"}})
        assert exc.value.code == "resource.reused_read_only"
        with pytest.raises(Conflict) as exc:
            service.deprecate(E22)
        assert exc.value.code == "resource.reused_not_deprecated"
        own = service.create("owl:Class", None, {"label": {"en": "Painting"}, "subClassOf": [{"ref": E22}]})
        service.update(own.local_id, {"label": {"en": "Painting on canvas"}, "subClassOf": [{"ref": E22}]})


class TestInsideTheOwnNamespace:
    """Q179: a copy keeps its URI; one inside the building project's namespace would count as own and become editable."""

    def test_taking_elements_inside_the_own_namespace_is_refused(self, crm):
        users = crm
        project = reusing(users, "wide")
        Project.objects.filter(pk=project.pk).update(namespace="http://www.cidoc-crm.org/")
        project.refresh_from_db()
        service = OntologyReuseService(project, users["editor"])
        with pytest.raises(Conflict) as exc:
            service.add_elements(ReleaseService.get(Project.objects.get(slug="crm"), "1"), [E22])
        assert exc.value.code == "reuse.inside_namespace" and E22 in exc.value.errors
        assert local_ids(project) == set()

    @pytest.mark.parametrize("namespace, refused", [("https://example.org/", True), ("https://other.org/", False)])
    def test_building_on_a_model_inside_the_own_namespace_is_refused(self, crm, namespace, refused):
        users = crm
        onto = ProjectService(users["target"]).create(
            {"slug": "onto", "kind": "ontology", "title": {"en": "o"}, "namespace": "https://example.org/onto/"}
        )
        onto.visibility = "public"
        onto.save(update_fields=["visibility"])
        ReleaseService(users["target"]).create_base(onto, "1")
        project = reusing(users, "mine", builds_on=())
        Project.objects.filter(pk=project.pk).update(namespace=namespace)
        project.refresh_from_db()
        body = {"project": "onto", "version": "1"}
        response = call(client_for("editor", users), "post", "/api/projects/mine/imports", body)
        assert (response.status_code, response.json().get("code")) == (
            (409, "reuse.inside_namespace") if refused else (201, None)
        )


@pytest.fixture
def both(crm):
    """A private and a public reusing ontology, each with every role, and a second ontology `sci` to build on."""
    users = crm
    ontology_release(users["target"], "sci", [cls("http://example.org/sci/S1")])
    return users, {v: reusing(users, f"{v}-app", visibility=v) for v in ("private", "public")}


@pytest.mark.parametrize("visibility", ["private", "public"])
@pytest.mark.parametrize("actor", ACTORS)
class TestPermissions:
    def test_add_import(self, both, actor, visibility):
        users, _ = both
        response = call(
            client_for(actor, users),
            "post",
            f"/api/projects/{visibility}-app/imports",
            {"project": "sci", "version": "1"},
        )
        assert response.status_code == expected_write(actor, visibility, 201, EDITORS), response.content

    def test_remove_import(self, both, actor, visibility):
        users, _ = both
        response = call(client_for(actor, users), "delete", f"/api/projects/{visibility}-app/imports/crm")
        assert response.status_code == expected_write(actor, visibility, 204, EDITORS), response.content

    def test_add_elements(self, both, actor, visibility):
        users, projects = both
        response = call(client_for(actor, users), "post", elements_url(f"{visibility}-app"), {"uris": [E22]})
        assert response.status_code == expected_write(actor, visibility, 200, EDITORS), response.content
        assert bool(local_ids(projects[visibility])) == (response.status_code == 200)

    def test_remove_element(self, both, actor, visibility):
        users, projects = both
        release = ReleaseService.get(Project.objects.get(slug="crm"), "1")
        OntologyReuseService(projects[visibility], users["owner"]).add_elements(release, [E55])
        url = elements_url(f"{visibility}-app") + f"?uri={quote(E55, safe='')}"
        response = call(client_for(actor, users), "delete", url)
        assert response.status_code == expected_write(actor, visibility, 204, EDITORS), response.content
