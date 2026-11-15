"""WP-107: `manage.py make_site_admin <orcid>` promotes and revokes site admins, never the last one."""

from io import StringIO

import pytest
from django.contrib.auth import get_user_model
from django.core.management import CommandError, call_command

ORCID = "0000-0002-1825-0097"
OTHER = "0000-0001-5109-3700"


def run(*args: str) -> str:
    out = StringIO()
    call_command("make_site_admin", *args, stdout=out)
    return out.getvalue()


def make_user(orcid: str, **flags):
    return get_user_model().objects.create(username=orcid, orcid=orcid, display_name="Jane Doe", **flags)


def admin_flags(orcid: str) -> tuple[bool, bool]:
    user = get_user_model().objects.get(orcid=orcid)
    return user.is_superuser, user.is_staff


@pytest.mark.django_db
def test_promote():
    make_user(ORCID)
    assert "is now a site admin" in run(ORCID)
    assert admin_flags(ORCID) == (True, True)


@pytest.mark.django_db
def test_promote_again_changes_nothing():
    make_user(ORCID, is_superuser=True, is_staff=True)
    assert "already a site admin" in run(ORCID)
    assert admin_flags(ORCID) == (True, True)


@pytest.mark.django_db
def test_promote_completes_half_set_flags():
    make_user(ORCID, is_staff=True)
    run(ORCID)
    assert admin_flags(ORCID) == (True, True)


@pytest.mark.django_db
def test_revoke():
    make_user(ORCID, is_superuser=True, is_staff=True)
    make_user(OTHER, is_superuser=True, is_staff=True)
    assert "no longer a site admin" in run(ORCID, "--revoke")
    assert admin_flags(ORCID) == (False, False)
    assert admin_flags(OTHER) == (True, True)


@pytest.mark.django_db
def test_revoke_a_non_admin_changes_nothing():
    make_user(ORCID)
    assert "not a site admin" in run(ORCID, "--revoke")


@pytest.mark.django_db
def test_unknown_orcid():
    make_user(OTHER)
    with pytest.raises(CommandError, match="sign in once with ORCID first") as error:
        run(ORCID)
    assert error.value.returncode == 1


@pytest.mark.django_db
@pytest.mark.parametrize(
    "orcid",
    [
        "0000-0002-1825-009",
        "0000-0002-1825-0097 ",
        "x0000-0002-1825-0097",
        "0000-0002-1825-009x",
        "%",
        "0000000218250097",
        "",
    ],
)
def test_malformed_orcid(orcid):
    make_user(ORCID)
    with pytest.raises(CommandError, match="Not an ORCID iD") as error:
        run(orcid)
    assert error.value.returncode == 1
    assert admin_flags(ORCID) == (False, False)


@pytest.mark.django_db
def test_revoke_refuses_the_last_superuser():
    make_user(ORCID, is_superuser=True, is_staff=True)
    make_user(OTHER, is_superuser=True, is_staff=True, is_active=False)  # deactivated: cannot sign in, does not count
    with pytest.raises(CommandError, match="last site admin") as error:
        run(ORCID, "--revoke")
    assert error.value.returncode == 1
    assert admin_flags(ORCID) == (True, True)


@pytest.mark.django_db
def test_createsuperuser_account_counts_as_another_admin():
    """The fallback account from createsuperuser (no ORCID iD) keeps the instance reachable."""
    get_user_model().objects.create_superuser(username="fallback", password="x" * 20)
    make_user(ORCID, is_superuser=True, is_staff=True)
    run(ORCID, "--revoke")
    assert admin_flags(ORCID) == (False, False)
