"""Settings guards for WP-002: PostgreSQL only, production cookie flags, no default secret in production."""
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
    result = read_settings({"ENVIRONMENT": "development"}, "s.SESSION_COOKIE_SECURE, s.CSRF_COOKIE_SECURE")
    assert result.returncode == 0, result.stderr
    assert result.stdout.strip() == "False False"


@pytest.mark.parametrize("secret_key", ["django-insecure-dev-only-change-me", "change-me", "x" * 49])
def test_production_refuses_default_or_weak_secret_key(secret_key):
    result = read_settings(
        {"ENVIRONMENT": "production", "SECRET_KEY": secret_key, "BASE_URI": "https://example.org/id"}, "s.SECRET_KEY"
    )
    assert result.returncode != 0
    assert "SECRET_KEY must be set in production" in result.stderr


def test_system_checks_pass():
    """manage.py check runs in the container entrypoint; pytest does not run it by itself."""
    from django.core.management import call_command

    call_command("check", fail_level="ERROR")


def test_production_requires_base_uri_and_it_is_normalized():
    missing = read_settings({"ENVIRONMENT": "production", "SECRET_KEY": "x" * 50, "BASE_URI": ""}, "s.BASE_URI")
    assert missing.returncode != 0 and "BASE_URI must be set in production" in missing.stderr
    ok = read_settings({"ENVIRONMENT": "production", "SECRET_KEY": "x" * 50, "BASE_URI": "https://example.org/id"}, "s.BASE_URI")
    assert ok.stdout.strip() == "https://example.org/id/"
