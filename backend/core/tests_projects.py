"""WP-010: permission matrix, last-owner invariant, slug rules, CSRF for project and membership endpoints."""
import json

import pytest
from allauth.socialaccount.models import SocialAccount
from django.contrib.auth import get_user_model
from django.test import Client

from core.models import Membership, Project

ACTORS = ["anonymous", "other", "viewer", "contributor", "editor", "owner", "superuser"]
MEMBER_ROLES = {"viewer": "viewer", "contributor": "contributor", "editor": "editor", "owner": "owner"}
ORCID = {name: f"0000-0000-0000-{i:04d}" for i, name in enumerate(ACTORS + ["target", "newbie"])}


def make_user(name: str, superuser: bool = False):
    user = get_user_model().objects.create_user(username=name, is_superuser=superuser, is_staff=superuser)
    SocialAccount.objects.create(user=user, provider="orcid", uid=ORCID[name])
    return user


@pytest.fixture
def world(db):
    users = {name: make_user(name, superuser=(name == "superuser")) for name in ACTORS[1:] + ["target", "newbie"]}
    projects = {}
    for visibility in ("private", "public"):
        project = Project.objects.create(slug=f"{visibility}-vocab", kind="vocabulary", title={"en": visibility},
                                         visibility=visibility)
        for name, role in MEMBER_ROLES.items():
            Membership.objects.create(project=project, user=users[name], role=role)
        Membership.objects.create(project=project, user=users["target"], role="contributor")
        projects[visibility] = project
    return users, projects


def client_for(actor: str, users) -> Client:
    client = Client()
    if actor != "anonymous":
        client.force_login(users[actor])
    return client


def call(client: Client, method: str, url: str, body: dict | None = None):
    kwargs = {"content_type": "application/json", "data": json.dumps(body)} if body is not None else {}
    return getattr(client, method)(url, **kwargs)


def expected_view(actor: str, visibility: str) -> int:
    if visibility == "private" and actor in ("anonymous", "other"):
        return 404
    return 200


def expected_manage(actor: str, visibility: str, success: int) -> int:
    if actor == "anonymous":
        return 401
    if actor in ("owner", "superuser"):
        return success
    if actor == "other" and visibility == "private":
        return 404
    return 403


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
    assert response.status_code == expected_manage(actor, visibility, success), response.content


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
    response = call(client_for(actor, users), "post", "/api/projects",
                    {"slug": f"new-{actor}", "kind": "ontology", "title": {"de": "Neu"}})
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


class TestSlugs:
    @pytest.mark.parametrize("slug", ["api", "admin", "comments", "ab", "Upper", "with_underscore", "-dash", "a" * 41])
    def test_invalid_or_reserved_slug_is_rejected(self, world, slug):
        users, _ = world
        response = call(client_for("other", users), "post", "/api/projects",
                        {"slug": slug, "kind": "vocabulary", "title": {"en": "x"}})
        assert response.status_code == 422

    def test_duplicate_slug_returns_409(self, world):
        users, _ = world
        response = call(client_for("other", users), "post", "/api/projects",
                        {"slug": "public-vocab", "kind": "vocabulary", "title": {"en": "x"}})
        assert response.status_code == 409

    def test_slug_is_immutable_after_release(self, world):
        users, projects = world
        Project.objects.filter(pk=projects["private"].pk).update(status="released")
        response = call(client_for("owner", users), "patch", "/api/projects/private-vocab", {"slug": "renamed-vocab"})
        assert response.status_code == 409


def test_released_project_cannot_be_deleted(world):
    users, projects = world
    Project.objects.filter(pk=projects["private"].pk).update(status="released")
    assert call(client_for("owner", users), "delete", "/api/projects/private-vocab").status_code == 409


def test_adding_unknown_orcid_returns_404(world):
    users, _ = world
    response = call(client_for("owner", users), "post", "/api/projects/private-vocab/members",
                    {"orcid": "0000-0002-1825-0097", "role": "viewer"})
    assert response.status_code == 404


def test_unsafe_request_without_csrf_token_is_rejected(world):
    users, _ = world
    client = Client(enforce_csrf_checks=True)
    client.force_login(users["owner"])
    response = call(client, "patch", "/api/projects/private-vocab", {"title": {"en": "x"}})
    assert response.status_code == 403
    assert Project.objects.get(slug="private-vocab").title == {"en": "private"}


def test_health_stays_open(db):
    assert Client().get("/api/health").status_code == 200
