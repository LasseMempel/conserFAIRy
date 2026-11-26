"""WP-010: permission matrix, last-owner invariant, slug rules, CSRF for project and membership endpoints."""

import threading

import pytest
from django.db import connection, transaction
from django.test import Client
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from core.models import Membership, Organisation, Project, Resource
from core.services.errors import Conflict
from core.services.projects import MembershipService, ProjectService
from core.testing.locks import second_waits
from core.testing import ACTORS, ORCID, build_world, call, client_for, expected_view, expected_write


VIEW_ENDPOINTS = [("get", "/api/projects/{slug}", None), ("get", "/api/projects/{slug}/members", None)]
MANAGE_ENDPOINTS = [
    ("patch", "/api/projects/{slug}", {"title": {"en": "renamed"}}, 200),
    ("post", "/api/projects/{slug}/members", {"orcid": ORCID["newbie"], "role": "editor"}, 201),
    ("patch", "/api/projects/{slug}/members/" + ORCID["target"], {"role": "editor"}, 200),
    ("delete", "/api/projects/{slug}/members/" + ORCID["target"], None, 204),
    ("delete", "/api/projects/{slug}", None, 204),
]


@pytest.mark.parametrize("visibility", ["private", "public"])
@pytest.mark.parametrize("actor", ACTORS)
@pytest.mark.parametrize("method,url,body", VIEW_ENDPOINTS)
def test_view_matrix(world, actor, visibility, method, url, body):
    users, projects = world
    response = call(client_for(actor, users), method, url.format(slug=projects[visibility].slug), body)
    assert response.status_code == expected_view(actor, visibility), response.content


@pytest.mark.parametrize("visibility", ["private", "public"])
@pytest.mark.parametrize("actor", ACTORS)
@pytest.mark.parametrize("method,url,body,success", MANAGE_ENDPOINTS)
def test_manage_matrix(world, actor, visibility, method, url, body, success):
    users, projects = world
    response = call(client_for(actor, users), method, url.format(slug=projects[visibility].slug), body)
    assert response.status_code == expected_write(actor, visibility, success, ("owner",)), response.content


@pytest.mark.parametrize("actor", ACTORS)
def test_list_shows_private_projects_only_to_members(world, actor):
    users, _ = world
    slugs = {p["slug"] for p in call(client_for(actor, users), "get", "/api/projects").json()}
    assert "public-vocab" in slugs
    assert ("private-vocab" in slugs) == (actor not in ("anonymous", "other"))


def test_list_filters_by_kind(world):
    users, _ = world
    Project.objects.create(slug="kur", kind="ontology", title={"en": "kur"}, visibility="public")
    slugs = [p["slug"] for p in call(client_for("other", users), "get", "/api/projects?kind=ontology").json()]
    assert slugs == ["kur"]


@pytest.mark.parametrize("actor,status", [(a, 401 if a == "anonymous" else 201) for a in ACTORS])
def test_create_requires_login_and_makes_creator_owner(world, actor, status):
    users, _ = world
    response = call(
        client_for(actor, users),
        "post",
        "/api/projects",
        {"slug": f"new-{actor}", "kind": "ontology", "title": {"de": "Neu"}},
    )
    assert response.status_code == status, response.content
    if status == 201:
        assert response.json()["role"] == "owner"
        assert Membership.objects.get(project__slug=f"new-{actor}", user=users[actor]).role == "owner"


def test_public_project_member_role_is_at_least_contributor(world):
    users, projects = world
    assert call(client_for("viewer", users), "get", "/api/projects/public-vocab").json()["role"] == "contributor"
    assert call(client_for("anonymous", users), "get", "/api/projects/public-vocab").json()["role"] == "viewer"


class TestLastOwner:
    def test_sole_owner_cannot_be_demoted_or_removed(self, world):
        users, _ = world
        owner = client_for("owner", users)
        url = f"/api/projects/private-vocab/members/{ORCID['owner']}"
        assert call(owner, "patch", url, {"role": "editor"}).status_code == 409
        assert call(owner, "delete", url).status_code == 409
        assert Membership.objects.get(project__slug="private-vocab", user=users["owner"]).role == "owner"

    def test_owner_can_step_down_when_another_owner_exists(self, world):
        users, _ = world
        owner = client_for("owner", users)
        call(owner, "patch", f"/api/projects/private-vocab/members/{ORCID['editor']}", {"role": "owner"})
        response = call(owner, "patch", f"/api/projects/private-vocab/members/{ORCID['owner']}", {"role": "editor"})
        assert response.status_code == 200


@pytest.mark.django_db(transaction=True)
def test_two_owners_stepping_down_concurrently_keep_one_owner():
    """Each request runs in its own transaction; the second waits for the project lock and then sees the first's change."""
    users, _ = build_world()
    Membership.objects.filter(project__slug="private-vocab", user=users["editor"]).update(role="owner")
    first_holds_lock, release_first = threading.Event(), threading.Event()
    results = {}

    def first():
        try:
            with transaction.atomic():
                MembershipService(users["owner"]).change_role("private-vocab", ORCID["owner"], "viewer")
                first_holds_lock.set()
                release_first.wait(5)
            results["first"] = "ok"
        finally:
            first_holds_lock.set()
            connection.close()

    def second():
        try:
            MembershipService(users["editor"]).change_role("private-vocab", ORCID["editor"], "viewer")
            results["second"] = "ok"
        except Exception as exc:  # noqa: BLE001 - the outcome is asserted below
            results["second"] = exc
        finally:
            connection.close()

    t1 = threading.Thread(target=first)
    t1.start()
    first_holds_lock.wait(5)
    t2 = threading.Thread(target=second)
    t2.start()
    t2.join(0.5)  # blocked on the project lock while the first transaction is open
    release_first.set()
    t1.join(5)
    t2.join(5)
    assert results["first"] == "ok"
    assert isinstance(results["second"], Conflict), results["second"]
    assert Membership.objects.filter(project__slug="private-vocab", role="owner").count() == 1


class TestSlugs:
    @pytest.mark.parametrize(
        "slug", ["api", "admin", "comments", "ab", "Upper", "with_underscore", "-dash", "a" * 41, "abc\n"]
    )
    def test_invalid_or_reserved_slug_is_rejected(self, world, slug):
        users, _ = world
        response = call(
            client_for("other", users),
            "post",
            "/api/projects",
            {"slug": slug, "kind": "vocabulary", "title": {"en": "x"}},
        )
        assert response.status_code == 422

    def test_duplicate_slug_returns_409(self, world):
        users, _ = world
        response = call(
            client_for("other", users),
            "post",
            "/api/projects",
            {"slug": "public-vocab", "kind": "vocabulary", "title": {"en": "x"}},
        )
        assert response.status_code == 409
        assert response.json() == {
            "detail": "Slug 'public-vocab' is already taken.",
            "field": "slug",
            "code": "project.slug_taken",
            "params": {"slug": "public-vocab"},
        }

    @pytest.mark.parametrize("languages", [["de\n"], ["en", "german"]])
    def test_invalid_language_tag_is_rejected(self, world, languages):
        users, _ = world
        response = call(
            client_for("other", users),
            "post",
            "/api/projects",
            {"slug": "lang-test", "kind": "vocabulary", "title": {"en": "x"}, "languages": languages},
        )
        assert response.status_code == 422


class TestLicense:
    @pytest.mark.parametrize("license_uri", ["https://creativecommons.org/licenses/by/4.0/", ""])
    def test_http_uri_or_empty_is_accepted(self, world, license_uri):
        users, _ = world
        response = call(client_for("owner", users), "patch", "/api/projects/private-vocab", {"license": license_uri})
        assert response.status_code == 200, response.content
        assert response.json()["license"] == license_uri

    @pytest.mark.parametrize("license_uri", ["CC BY 4.0", "javascript:alert(1)", "ftp://example.org/x", "https://"])
    def test_non_uri_is_rejected(self, world, license_uri):
        users, _ = world
        response = call(
            client_for("other", users),
            "post",
            "/api/projects",
            {"slug": "lic-test", "kind": "vocabulary", "title": {"en": "x"}, "license": license_uri},
        )
        assert response.status_code == 422


def test_released_project_cannot_be_deleted(world):
    users, projects = world
    Project.objects.filter(pk=projects["private"].pk).update(status="released")
    response = call(client_for("owner", users), "delete", "/api/projects/private-vocab")
    assert response.status_code == 409 and "field" not in response.json()  # not about one input: shown as an alert


class TestNamespaceChange:
    """Q24 and WP-206 D3: before the first release the namespace may change, but never so that kept own URIs turn foreign."""

    @pytest.fixture
    def continued(self, world):
        users, _ = world
        project = Project.objects.create(
            slug="cont", kind="ontology", origin="continued", namespace="https://own.org/o/", title={"en": "c"}
        )
        Membership.objects.create(project=project, user=users["owner"], role="owner")
        Resource.objects.create(project=project, type="owl:Class", local_id="https://own.org/o/Kept", data={})
        Resource.objects.create(project=project, type="owl:Class", local_id="http://xmlns.com/foaf/0.1/Person", data={})
        return users

    @pytest.mark.parametrize("namespace", ["https://own.org/p/", ""])
    def test_refused_when_a_kept_own_uri_would_lie_outside(self, continued, namespace):
        with pytest.raises(Conflict) as exc:
            ProjectService(continued["owner"]).update("cont", {"namespace": namespace})
        assert exc.value.code == "project.namespace_fixed"
        assert Project.objects.get(slug="cont").namespace == "https://own.org/o/"

    def test_refused_when_a_taken_foreign_uri_would_lie_inside(self, continued):
        """Q179: `https://own.org/` keeps `Kept` own but would also contain the taken copy, which would turn editable."""
        project = Project.objects.get(slug="cont")
        Resource.objects.create(project=project, type="owl:Class", local_id="https://own.org/crm/E22", data={})
        with pytest.raises(Conflict) as exc:
            ProjectService(continued["owner"]).update("cont", {"namespace": "https://own.org/"})
        assert exc.value.code == "project.namespace_fixed"

    @pytest.mark.django_db(transaction=True)
    def test_a_namespace_change_waits_for_a_take_and_then_refuses(self, continued):
        """The change locks the project row, so a take committed meanwhile is seen by the check (Q179, ADR-0024 A4)."""
        project = Project.objects.get(slug="cont")

        def take():
            Project.objects.select_for_update().get(pk=project.pk)
            Resource.objects.create(project=project, type="owl:Class", local_id="https://own.org/crm/E22", data={})

        def change():
            return ProjectService(continued["owner"]).update("cont", {"namespace": "https://own.org/"})

        blocked, result = second_waits(take, change)
        assert blocked and isinstance(result, Conflict) and result.code == "project.namespace_fixed"

    def test_allowed_when_every_kept_own_uri_stays_inside(self, continued):
        ProjectService(continued["owner"]).update("cont", {"namespace": "https://own.org/"})
        assert Project.objects.get(slug="cont").namespace == "https://own.org/"


class TestOwners:
    """WP-211 (Q163): `owners` names who a personal project belongs to, on every response the caller may read."""

    @pytest.fixture
    def named(self, world):
        users, projects = world
        names = {"owner": "Anna M.", "target": "Ben K.", "editor": "Edith E.", "newbie": "  "}
        for name, display in names.items():
            users[name].display_name = display
            users[name].save(update_fields=["display_name"])
        for visibility in ("private", "public"):
            Membership.objects.filter(project=projects[visibility], user=users["target"]).update(role="owner")
            Membership.objects.create(project=projects[visibility], user=users["newbie"], role="owner")
        return users, projects

    def test_owners_earliest_first_no_editors_and_no_empty_names(self, named):
        users, _ = named
        owners = call(client_for("viewer", users), "get", "/api/projects/private-vocab").json()["owners"]
        assert owners == [{"name": "Anna M.", "orcid": ORCID["owner"]}, {"name": "Ben K.", "orcid": ORCID["target"]}]

    def test_an_organisation_project_names_no_person(self, named):
        users, projects = named
        organisation = Organisation.objects.create(segment="leiza", name={"en": "LEIZA"}, verified_at=timezone.now())
        Project.objects.filter(pk=projects["public"].pk).update(organisation=organisation)
        assert call(client_for("anonymous", users), "get", "/api/projects/public-vocab").json()["owners"] == []

    def test_anonymous_readers_see_owners_of_public_projects_private_stays_hidden(self, named):
        users, _ = named
        client = client_for("anonymous", users)
        listed = {p["slug"]: p["owners"] for p in call(client, "get", "/api/projects").json()}
        assert list(listed) == ["public-vocab"] and [o["name"] for o in listed["public-vocab"]] == ["Anna M.", "Ben K."]
        assert call(client, "get", "/api/projects/private-vocab").status_code == 404
        assert call(client_for("other", users), "get", "/api/projects/private-vocab").status_code == 404

    def test_the_list_loads_owners_in_one_query(self, named):
        users, _ = named
        client = client_for("anonymous", users)

        def queries() -> int:
            with CaptureQueriesContext(connection) as captured:
                assert call(client, "get", "/api/projects").status_code == 200
            return len(captured)

        before = queries()
        for i in range(3):
            project = Project.objects.create(
                slug=f"more-{i}", kind="vocabulary", title={"en": "m"}, visibility="public"
            )
            Membership.objects.create(project=project, user=users["owner"], role="owner")
        assert queries() == before


def test_adding_unknown_orcid_returns_404(world):
    users, _ = world
    response = call(
        client_for("owner", users),
        "post",
        "/api/projects/private-vocab/members",
        {"orcid": "0000-0002-1825-0097", "role": "viewer"},
    )
    assert response.status_code == 404


def test_unsafe_request_without_csrf_token_is_rejected(world):
    users, _ = world
    client = Client(enforce_csrf_checks=True)
    client.force_login(users["owner"])
    response = call(client, "patch", "/api/projects/private-vocab", {"title": {"en": "x"}})
    assert response.status_code == 403
    assert Project.objects.get(slug="private-vocab").title == {"en": "private"}


@pytest.mark.parametrize(
    "title,expected", [("A\u202eevil", 422), ("A\u200bB", 422), ("Stra\u00adße", 200), ("Auf\u200clage", 200)]
)
def test_title_rejects_invisible_characters(world, title, expected):  # WP-077, S-12: a non-import write
    users, _ = world
    response = call(client_for("owner", users), "patch", "/api/projects/private-vocab", {"title": {"de": title}})
    assert response.status_code == expected, response.content
    assert (Project.objects.get(slug="private-vocab").title == {"de": title}) is (expected == 200)


def test_health_stays_open(db):
    assert Client().get("/api/health").status_code == 200


@pytest.mark.parametrize(
    "actor, member",
    [
        ("anonymous", False),
        ("other", False),
        ("superuser", False),
        ("viewer", True),
        ("contributor", True),
        ("owner", True),
    ],
)
def test_member_flag_counts_only_memberships(world, actor, member):
    """WP-026 review finding: "My projects" lists memberships only; public access and site-admin rights are no membership."""
    users, _ = world
    listed = {p["slug"]: p for p in client_for(actor, users).get("/api/projects").json()}
    assert listed["public-vocab"]["member"] is member
    detail = client_for(actor, users).get("/api/projects/public-vocab").json()
    assert detail["member"] is member
