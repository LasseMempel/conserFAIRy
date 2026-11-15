"""Settings guards (WP-002, WP-081): PostgreSQL only, production cookie flags, no placeholder secret outside DEBUG."""

import os
import subprocess
import sys
from pathlib import Path

import pytest
from django.db import connection

BACKEND_DIR = Path(__file__).resolve().parent.parent


def read_settings(extra_env: dict[str, str], expression: str) -> subprocess.CompletedProcess:
    """Import settings in a fresh interpreter with the given environment and print one expression."""
    env = {**os.environ, "DJANGO_SETTINGS_MODULE": "djangoproject.settings", **extra_env}
    code = f"import django; django.setup(); from django.conf import settings as s; print({expression})"
    return subprocess.run([sys.executable, "-c", code], cwd=BACKEND_DIR, env=env, capture_output=True, text=True)


def test_database_is_postgresql():
    assert connection.vendor == "postgresql"


def test_production_cookies_are_secure():
    result = read_settings(
        {"ENVIRONMENT": "production", "SECRET_KEY": "x" * 50, "DEBUG": "False", "BASE_URI": "https://example.org/id"},
        "s.SESSION_COOKIE_SECURE, s.CSRF_COOKIE_SECURE",
    )
    assert result.returncode == 0, result.stderr
    assert result.stdout.strip() == "True True"


def test_development_cookies_are_not_secure():
    result = read_settings(
        {"ENVIRONMENT": "development", "DEBUG": "True"}, "s.SESSION_COOKIE_SECURE, s.CSRF_COOKIE_SECURE"
    )
    assert result.returncode == 0, result.stderr
    assert result.stdout.strip() == "False False"


@pytest.mark.parametrize("environment", ["production", "development"])
@pytest.mark.parametrize("secret_key", ["django-insecure-dev-only-change-me", "change-me", "x" * 49])
def test_placeholder_or_weak_secret_key_refused_outside_debug(environment, secret_key):
    """Audit S-4: a local stack (development, DEBUG off) refuses the placeholder too, not only production."""
    result = read_settings(
        {"ENVIRONMENT": environment, "DEBUG": "False", "SECRET_KEY": secret_key, "BASE_URI": "https://example.org/id"},
        "s.SECRET_KEY",
    )
    assert result.returncode != 0
    assert "SECRET_KEY must be set whenever DEBUG is off" in result.stderr


def test_production_refuses_placeholder_even_with_debug():
    result = read_settings(
        {"ENVIRONMENT": "production", "DEBUG": "True", "SECRET_KEY": "change-me", "BASE_URI": "https://example.org/id"},
        "s.SECRET_KEY",
    )
    assert result.returncode != 0 and "SECRET_KEY must be set" in result.stderr


def test_placeholder_secret_key_accepted_in_debug():
    result = read_settings({"ENVIRONMENT": "development", "DEBUG": "True", "SECRET_KEY": "change-me"}, "s.SECRET_KEY")
    assert result.returncode == 0, result.stderr
    assert result.stdout.strip() == "change-me"


SPEC_STATUS = 'Client(SERVER_NAME="localhost").get("/_allauth/openapi.json").status_code'


@pytest.mark.parametrize(("debug", "status"), [("True", "200"), ("False", "404")])
def test_allauth_spec_served_only_in_debug(debug, status):
    """Audit S-11: the OpenAPI spec route exists only in DEBUG; `make api` exports it from a DEBUG settings module."""
    result = read_settings(
        {"ENVIRONMENT": "development", "DEBUG": debug, "SECRET_KEY": "k" * 50, "ALLOWED_HOSTS": "localhost"},
        f"__import__('django.test', fromlist=['Client']).{SPEC_STATUS}",
    )
    assert result.returncode == 0, result.stderr
    assert result.stdout.strip() == status


def test_system_checks_pass():
    """manage.py check runs in the container entrypoint; pytest does not run it by itself."""
    from django.core.management import call_command

    call_command("check", fail_level="ERROR")


def test_production_requires_base_uri_and_it_is_normalized():
    missing = read_settings({"ENVIRONMENT": "production", "SECRET_KEY": "x" * 50, "BASE_URI": ""}, "s.BASE_URI")
    assert missing.returncode != 0 and "BASE_URI must be set in production" in missing.stderr
    ok = read_settings(
        {"ENVIRONMENT": "production", "SECRET_KEY": "x" * 50, "BASE_URI": "https://example.org/id"}, "s.BASE_URI"
    )
    assert ok.stdout.strip() == "https://example.org/id/"


# --- WP-105: the app under a path prefix ---------------------------------------------------------------------------------


@pytest.mark.parametrize("prefix", ["/conserfairy/", "conserfairy", "/ConserFAIRy", "/a/b", "/x y", "//evil.example"])
def test_url_prefix_is_validated(prefix):
    result = read_settings({"URL_PREFIX": prefix}, "s.URL_PREFIX")
    assert result.returncode != 0
    assert "URL_PREFIX must be empty or like /conserfairy" in result.stderr


def test_url_prefix_empty_keeps_the_root():
    result = read_settings(
        {"URL_PREFIX": ""},
        "s.FORCE_SCRIPT_NAME, s.STATIC_URL, s.SESSION_COOKIE_PATH, s.CSRF_COOKIE_PATH, s.SESSION_COOKIE_NAME, s.CSRF_COOKIE_NAME",
    )
    assert result.returncode == 0, result.stderr
    assert result.stdout.split() == ["None", "/static/", "/", "/", "conserfairy_sessionid", "conserfairy_csrftoken"]


def test_url_prefix_sets_script_name_static_and_cookie_paths():
    result = read_settings(
        {"URL_PREFIX": "/conserfairy"},
        "s.FORCE_SCRIPT_NAME, s.STATIC_URL, s.SESSION_COOKIE_PATH, s.CSRF_COOKIE_PATH, s.SESSION_COOKIE_NAME, s.CSRF_COOKIE_NAME",
    )
    assert result.returncode == 0, result.stderr
    assert result.stdout.split() == [
        "/conserfairy",
        "/conserfairy/static/",
        "/conserfairy/",
        "/conserfairy/",
        "conserfairy_sessionid",
        "conserfairy_csrftoken",
    ]


def test_orcid_callback_url_carries_the_prefix():
    """The redirect URI registered at ORCID: <host>/conserfairy/accounts/orcid/login/callback/."""
    result = read_settings(
        {"URL_PREFIX": "/conserfairy"}, "__import__('django.urls', fromlist=['reverse']).reverse('orcid_callback')"
    )
    assert result.returncode == 0, result.stderr
    assert result.stdout.strip() == "/conserfairy/accounts/orcid/login/callback/"


@pytest.mark.django_db
def test_orcid_redirect_uri_carries_the_prefix(settings):
    """The provider redirect sends ORCID the callback under the prefix (acceptance WP-105). Gunicorn's WSGIHandler sets the
    script prefix from FORCE_SCRIPT_NAME on every request; the test client does not, so the test sets it the same way."""
    from urllib.parse import parse_qs, urlparse

    from django.test import Client
    from django.urls import set_script_prefix

    settings.FORCE_SCRIPT_NAME = "/conserfairy"
    set_script_prefix(settings.FORCE_SCRIPT_NAME)
    try:
        response = Client(SERVER_NAME="localhost").post(
            "/_allauth/browser/v1/auth/provider/redirect",
            {"provider": "orcid", "callback_url": "http://localhost/conserfairy/auth/callback", "process": "login"},
        )
    finally:
        set_script_prefix("/")
    assert response.status_code == 302
    redirect_uri = parse_qs(urlparse(response.headers["Location"]).query)["redirect_uri"][0]
    assert redirect_uri == "http://localhost/conserfairy/accounts/orcid/login/callback/"
    assert response.cookies["conserfairy_sessionid"]["path"] == "/"  # the test settings run at the root
