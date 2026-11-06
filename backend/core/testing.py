"""Shared test helpers: actors with ORCID iDs, a private and a public project with every role, HTTP helpers."""
import json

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


def build_world():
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
    return 404 if visibility == "private" and actor in ("anonymous", "other") else 200


def expected_write(actor: str, visibility: str, success: int, allowed: tuple[str, ...]) -> int:
    """Status for an unsafe request: 401 anonymous, 404 hidden private project, 403 role too low."""
    if actor == "anonymous":
        return 401
    if actor in allowed or actor == "superuser":
        return success
    if actor == "other" and visibility == "private":
        return 404
    return 403
