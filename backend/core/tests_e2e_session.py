"""WP-020: the e2e session command creates a working login and refuses to run outside development/CI."""

import pytest
from django.core.management import CommandError, call_command
from django.conf import settings
from django.test import Client, override_settings


def run(orcid: str = "0000-0002-1825-0097") -> str:
    from io import StringIO

    out = StringIO()
    call_command("e2e_session", orcid=orcid, stdout=out)
    return out.getvalue().strip()


@pytest.mark.django_db
@override_settings(DEBUG=True, IS_PRODUCTION=False)
def test_session_cookie_logs_in():
    client = Client()
    client.cookies[settings.SESSION_COOKIE_NAME] = run()
    response = client.get("/_allauth/browser/v1/auth/session")
    assert response.status_code == 200, response.content
    assert response.json()["data"]["user"]["orcid"] == "0000-0002-1825-0097"


@pytest.mark.django_db
@override_settings(DEBUG=True, IS_PRODUCTION=False)
def test_reuses_the_user():
    run()
    run()
    from django.contrib.auth import get_user_model

    assert get_user_model().objects.filter(orcid="0000-0002-1825-0097").count() == 1


@pytest.mark.django_db
@pytest.mark.parametrize("debug,e2e,production", [(False, None, False), (True, None, True), (False, "1", True)])
def test_refuses_outside_dev(monkeypatch, debug, e2e, production):
    if e2e:
        monkeypatch.setenv("E2E", e2e)
    else:
        monkeypatch.delenv("E2E", raising=False)
    with override_settings(DEBUG=debug, IS_PRODUCTION=production), pytest.raises(CommandError):
        run()


@pytest.mark.django_db
@override_settings(DEBUG=False, IS_PRODUCTION=False)
def test_allowed_with_e2e_flag(monkeypatch):
    monkeypatch.setenv("E2E", "1")
    assert run()


@pytest.mark.django_db
@override_settings(DEBUG=True, IS_PRODUCTION=False)
def test_rejects_invalid_orcid():
    with pytest.raises(CommandError):
        run("not-an-orcid")
