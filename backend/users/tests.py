"""WP-005: user model constraints, ORCID name extraction, adapter guard, user directory. WP-108: stored ORCID record trimmed."""
from types import SimpleNamespace

import pytest
from allauth.core.context import request_context
from allauth.core.exceptions import ImmediateHttpResponse
from allauth.socialaccount.models import SocialAccount, SocialLogin
from django.db import IntegrityError, connection
from django.db.migrations.executor import MigrationExecutor
from django.test import RequestFactory

from core.services.errors import NotFound
from core.services.users import UserDirectory
from users.adapters import OrcidSocialAccountAdapter, kept_record, orcid_name
from users.models import User

ORCID = "0000-0002-1825-0097"


def login(uid: str, provider: str = "orcid", record: dict | None = None):
    return SimpleNamespace(account=SimpleNamespace(uid=uid, provider=provider, extra_data=record or {}))


@pytest.mark.django_db
class TestModel:
    def test_orcid_is_unique(self):
        User.objects.create_user(username="a", orcid=ORCID)
        with pytest.raises(IntegrityError):
            User.objects.create_user(username="b", orcid=ORCID)

    def test_orcid_format_is_checked(self):
        with pytest.raises(IntegrityError):
            User.objects.create_user(username="a", orcid="0000-0002-1825-009")

    def test_superuser_without_orcid(self):
        assert User.objects.create_superuser(username="admin", password="x" * 12).orcid is None
        User.objects.create_user(username="other")  # several users without ORCID iD


@pytest.mark.parametrize("record,name", [
    ({"person": {"name": {"given-names": {"value": " Jane "}, "family-name": {"value": "Doe"}}}}, "Jane Doe"),
    ({"person": {"name": {"credit-name": {"value": "J. Doe"}}}}, "J. Doe"),
    ({"person": {"name": None}}, ""),  # name not public
    ({}, ""),
])
def test_orcid_name(record, name):
    assert orcid_name(record) == name


@pytest.mark.parametrize("sociallogin", [login("not-an-orcid"), login(ORCID, provider="github"), login(ORCID + "\n"),
                                         login("٠٠٠٠-0002-1825-0097")])  # Arabic-Indic digits
def test_adapter_refuses_logins_without_a_valid_orcid(sociallogin):
    with pytest.raises(ImmediateHttpResponse):
        OrcidSocialAccountAdapter._sync(User(username="x"), sociallogin)


def test_adapter_keeps_a_name_when_the_record_has_none():
    user = User(username="x", display_name="Known")
    assert OrcidSocialAccountAdapter._sync(user, login(ORCID)) == ["orcid"]
    assert (user.orcid, user.display_name) == (ORCID, "Known")


@pytest.mark.django_db
def test_directory():
    user = User.objects.create_user(username="jane", orcid=ORCID, display_name="Jane Doe")
    directory = UserDirectory()
    assert directory.by_orcid(ORCID) == user
    assert directory.orcids([user]) == {user.pk: ORCID}
    assert directory.display_name(User(username="bare")) == "bare"
    with pytest.raises(NotFound):
        directory.by_orcid("0000-0000-0000-0000")


# --- WP-108: only the iD block and the name of the ORCID record are stored --------
IDENTIFIER = {"uri": f"https://sandbox.orcid.org/{ORCID}", "path": ORCID, "host": "sandbox.orcid.org"}
NAME = {"given-names": {"value": "Jane"}, "family-name": {"value": "Doe"}}
KEPT = {"orcid-identifier": IDENTIFIER, "person": {"name": NAME}}
FULL = {"orcid-identifier": IDENTIFIER, "activities-summary": {"works": {"group": [{"title": "Paper"}]}},
        "person": {"name": NAME, "emails": {"email": [{"email": "jane@example.org"}]}, "addresses": {"address": [{}]},
                   "biography": {"content": "Private bio"}}}


@pytest.mark.parametrize("record,kept", [
    (FULL, KEPT),
    ({"orcid-identifier": IDENTIFIER, "person": None}, {"orcid-identifier": IDENTIFIER}),
    ({"person": {"name": None, "biography": {}}}, {"person": {"name": None}}),
    ({}, {}),
])
def test_kept_record(record, kept):
    assert kept_record(record) == kept


@pytest.mark.django_db
class TestTrimmedRecord:
    def assert_trimmed(self, account):
        account.refresh_from_db()
        assert account.extra_data == KEPT
        assert account.get_provider_account().get_profile_url() == IDENTIFIER["uri"]

    def test_signup_stores_the_trimmed_record(self):
        sociallogin = SocialLogin(user=User(username="new"), account=SocialAccount(provider="orcid", uid=ORCID,
                                                                                  extra_data=FULL))
        user = OrcidSocialAccountAdapter().populate_user(None, sociallogin, {"email": "jane@example.org"})
        assert (user.orcid, user.display_name, user.email) == (ORCID, "Jane Doe", "jane@example.org")
        user.save()
        sociallogin.account.user = user
        sociallogin.account.save()  # what SocialLogin.save stores
        self.assert_trimmed(sociallogin.account)

    def test_login_trims_what_allauth_stored(self):
        user = User.objects.create_user(username="jane", orcid=ORCID, display_name="Old")
        account = SocialAccount.objects.create(user=user, provider="orcid", uid=ORCID, extra_data=KEPT)
        sociallogin = SocialLogin(account=SocialAccount(provider="orcid", uid=ORCID, extra_data=FULL))
        with request_context(RequestFactory().get("/")):
            sociallogin.lookup()  # allauth saves the full record first
            OrcidSocialAccountAdapter().pre_social_login(None, sociallogin)
        user.refresh_from_db()
        assert user.display_name == "Jane Doe"
        self.assert_trimmed(account)


@pytest.mark.django_db(transaction=True)
def test_migration_trims_stored_records():
    executor = MigrationExecutor(connection)
    executor.migrate([("users", "0001_users")])
    user = User.objects.create_user(username="jane", orcid=ORCID)
    account = SocialAccount.objects.create(user=user, provider="orcid", uid=ORCID, extra_data=FULL)
    executor = MigrationExecutor(connection)
    executor.loader.build_graph()
    executor.migrate(executor.loader.graph.leaf_nodes())
    account.refresh_from_db()
    assert account.extra_data == KEPT
    executor = MigrationExecutor(connection)
    executor.loader.build_graph()
    executor.migrate([("users", "0001_users")])  # reverse is a no-op
    account.refresh_from_db()
    assert account.extra_data == KEPT
    executor = MigrationExecutor(connection)
    executor.loader.build_graph()
    executor.migrate(executor.loader.graph.leaf_nodes())
