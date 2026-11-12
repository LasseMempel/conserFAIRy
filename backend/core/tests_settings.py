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
    result = read_settings({"ENVIRONMENT": "development", "DEBUG": "True"}, "s.SESSION_COOKIE_SECURE, s.CSRF_COOKIE_SECURE")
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
    ok = read_settings({"ENVIRONMENT": "production", "SECRET_KEY": "x" * 50, "BASE_URI": "https://example.org/id"}, "s.BASE_URI")
    assert ok.stdout.strip() == "https://example.org/id/"
