"""WP-005: user model constraints, ORCID name extraction, adapter guard, user directory."""
from types import SimpleNamespace

import pytest
from allauth.core.exceptions import ImmediateHttpResponse
from django.db import IntegrityError

from core.services.errors import NotFound
from core.services.users import UserDirectory
from users.adapters import OrcidSocialAccountAdapter, orcid_name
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
