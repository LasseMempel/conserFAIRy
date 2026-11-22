"""WP-101, ADR-0026: organisations created only by the command, members managed by organisation admins, last-admin rule,
segments and project slugs reserved against each other."""

import pytest
from django.core.management import CommandError, call_command

from core.api import api
from core.models import Organisation, OrganisationMembership
from core.testing import ORCID, call, client_for

ROR = "https://ror.org/05x4m5k97"
MEMBERS = "/api/organisations/leiza/members"


def create(*args: str):
    call_command("create_organisation", *args)


@pytest.fixture
def org(world):
    """`leiza` with `owner` as admin and `editor` as member; `other` is a stranger."""
    users, _ = world
    create(
        "--segment", "leiza", "--name-de", "LEIZA", "--name-en", "LEIZA", "--identifier", ROR, "--admin", ORCID["owner"]
    )
    organisation = Organisation.objects.get(segment="leiza")
    OrganisationMembership.objects.create(organisation=organisation, user=users["editor"], role="member")
    return organisation


class TestCommand:
    def test_creates_a_verified_organisation_with_its_admin(self, world):
        users, _ = world
        create(*"--segment leiza --name-de L --name-en L --verified-by superuser".split(), "--admin", ORCID["owner"])
        organisation = Organisation.objects.get(segment="leiza")
        assert organisation.verified_by == users["superuser"] and organisation.verified_at
        membership = organisation.memberships.get()
        assert (membership.user, membership.role, membership.source) == (users["owner"], "admin", "manual")

    @pytest.mark.parametrize(
        "args, message",
        [
            ("--segment private-vocab", "already taken"),  # a project slug
            ("--segment api", "reserved"),
            ("--segment Bad_Segment", "slug"),
            ("--segment new-org --identifier not-an-iri", "http"),
            ("--segment new-org --identifier https://ror.org/05x4m5k97", "another organisation"),
            ("--segment new-org --identifier http://localhost:8000/conserfairy/leiza/", "conserFAIRy"),
            ("--segment new-org --admin 0000-0000-0000-9999", "ORCID"),
            ("--segment new-org --verified-by owner", "site admin"),
            ("--segment leiza", "pass --admin"),  # taken segment
        ],
    )
    def test_refuses(self, org, settings, args, message):
        settings.BASE_URI = "http://localhost:8000/conserfairy/"
        with pytest.raises(CommandError, match=message):
            create(*args.split(), "--name-de", "X", "--name-en", "X")
        assert Organisation.objects.count() == 1

    def test_rerun_adds_an_admin_and_changes_nothing_else(self, org, world):
        users, _ = world
        create("--segment", "leiza", "--admin", ORCID["editor"])
        create("--segment", "leiza", "--name-en", "LEIZA", "--identifier", ROR, "--admin", ORCID["viewer"])
        roles = dict(org.memberships.values_list("user__username", "role"))
        assert roles == {"owner": "admin", "editor": "admin", "viewer": "admin"}
        org.refresh_from_db()
        assert (org.name, org.identifiers) == ({"de": "LEIZA", "en": "LEIZA"}, [ROR])

    @pytest.mark.parametrize("args", ["--name-en Other", "--identifier https://www.wikidata.org/entity/Q1"])
    def test_rerun_never_changes_name_or_identifiers(self, org, args):
        with pytest.raises(CommandError, match="keeps its name and identifiers"):
            create("--segment", "leiza", *args.split(), "--admin", ORCID["viewer"])


def test_the_api_offers_no_create_rename_or_verify():
    paths = api.get_openapi_schema()["paths"]
    organisation_ops = {(m, p) for p, ms in paths.items() if p.startswith("/api/organisations") for m in ms}
    assert organisation_ops == {
        ("get", "/api/organisations"),
        ("get", "/api/organisations/{segment}"),
        ("get", "/api/organisations/{segment}/members"),
        ("post", "/api/organisations/{segment}/members"),
        ("patch", "/api/organisations/{segment}/members/{orcid}"),
        ("delete", "/api/organisations/{segment}/members/{orcid}"),
    }


class TestPublicReads:
    @pytest.mark.parametrize("actor", ["anonymous", "other", "editor"])
    def test_list_and_detail_are_public(self, org, world, actor):
        users, _ = world
        client = client_for(actor, users)
        listed = call(client, "get", "/api/organisations").json()
        detail = call(client, "get", "/api/organisations/leiza").json()
        assert [o["segment"] for o in listed] == ["leiza"]
        assert detail["identifiers"] == [ROR] and detail["uri"].endswith("/leiza/")
        assert detail["role"] == ("member" if actor == "editor" else None)

    def test_unknown_organisation_is_404(self, world):
        response = call(client_for("anonymous", world[0]), "get", "/api/organisations/missing")
        assert (response.status_code, response.json()["code"]) == (404, "organisation.not_found")


class TestMembers:
    @pytest.mark.parametrize(
        "actor, status", [("anonymous", 401), ("other", 403), ("editor", 200), ("owner", 200), ("superuser", 200)]
    )
    def test_members_list_is_for_members(self, org, world, actor, status):
        response = call(client_for(actor, world[0]), "get", MEMBERS)
        assert response.status_code == status
        if status == 200:
            assert {m["orcid"]: (m["role"], m["source"]) for m in response.json()} == {
                ORCID["owner"]: ("admin", "manual"),
                ORCID["editor"]: ("member", "manual"),
            }

    @pytest.mark.parametrize(
        "method, url, body, success",
        [
            ("post", MEMBERS, {"orcid": ORCID["newbie"], "role": "member"}, 201),
            ("patch", f"{MEMBERS}/{ORCID['editor']}", {"role": "admin"}, 200),
            ("delete", f"{MEMBERS}/{ORCID['editor']}", None, 204),
        ],
    )
    @pytest.mark.parametrize(
        "actor", ["anonymous", "other", "editor", "owner", "superuser"]
    )  # editor = member, owner = admin
    def test_only_admins_manage_members(self, org, world, method, url, body, success, actor):
        expected = {"anonymous": 401, "other": 403, "editor": 403}.get(actor, success)
        assert call(client_for(actor, world[0]), method, url, body).status_code == expected

    def test_source_is_not_settable(self, org, world):
        body = {"orcid": ORCID["newbie"], "role": "member", "source": "federation"}
        response = call(client_for("owner", world[0]), "post", MEMBERS, body)
        assert response.json()["source"] == "manual"
        assert org.memberships.get(user=world[0]["newbie"]).source == "manual"

    def test_adding_twice_or_an_unknown_orcid_is_refused(self, org, world):
        owner = client_for("owner", world[0])
        twice = call(owner, "post", MEMBERS, {"orcid": ORCID["editor"], "role": "member"})
        unknown = call(owner, "post", MEMBERS, {"orcid": "0000-0000-0000-9999", "role": "member"})
        assert (twice.status_code, twice.json()["code"]) == (409, "organisation.member_exists")
        assert (unknown.status_code, unknown.json()["code"]) == (404, "member.unknown_orcid")

    def test_unsafe_request_without_csrf_token_is_rejected(self, org, world):
        client = client_for("owner", world[0])
        client.handler.enforce_csrf_checks = True
        response = call(client, "post", MEMBERS, {"orcid": ORCID["newbie"], "role": "member"})
        assert response.status_code == 403


class TestLastAdmin:
    @pytest.mark.parametrize("method, body", [("patch", {"role": "member"}), ("delete", None)])
    def test_the_last_admin_can_neither_be_demoted_nor_leave(self, org, world, method, body):
        response = call(client_for("owner", world[0]), method, f"{MEMBERS}/{ORCID['owner']}", body)
        assert (response.status_code, response.json()["code"]) == (409, "organisation.last_admin")
        assert org.memberships.get(user=world[0]["owner"]).role == "admin"

    def test_an_admin_can_step_down_when_another_admin_exists(self, org, world):
        owner = client_for("owner", world[0])
        call(owner, "patch", f"{MEMBERS}/{ORCID['editor']}", {"role": "admin"})
        assert call(owner, "patch", f"{MEMBERS}/{ORCID['owner']}", {"role": "member"}).status_code == 200
        assert call(owner, "patch", f"{MEMBERS}/{ORCID['owner']}", {"role": "admin"}).status_code == 403

    def test_a_member_who_is_not_one_is_404(self, org, world):
        response = call(client_for("owner", world[0]), "delete", f"{MEMBERS}/{ORCID['viewer']}")
        assert (response.status_code, response.json()["code"]) == (404, "organisation.member_not_found")


def test_a_project_cannot_take_an_organisation_segment(org, world):
    body = {"slug": "leiza", "kind": "vocabulary", "title": {"en": "x"}}
    response = call(client_for("other", world[0]), "post", "/api/projects", body)
    assert (response.status_code, response.json()["code"]) == (422, "project.slug_reserved")
