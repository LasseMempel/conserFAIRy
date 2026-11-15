"""WP-057: the e2e database is the `_e2e` sibling of the configured one and is only recreated in development/CI."""

import psycopg
from psycopg import sql
import pytest
from django.conf import settings
from django.core.management import CommandError, call_command
from django.test import override_settings

from core.management.e2e import E2eDatabase

CONFIG = {"NAME": "conserfairy", "USER": "cf", "PASSWORD": "p@ss/word", "HOST": "db.local", "PORT": "5433"}


def test_url_derivation():
    database = E2eDatabase(CONFIG)
    assert database.name == "conserfairy_e2e"
    assert database.url == "postgres://cf:p%40ss%2Fword@db.local:5433/conserfairy_e2e"


def test_name_already_e2e_is_kept():
    assert E2eDatabase({**CONFIG, "NAME": "x_e2e"}).name == "x_e2e"


def test_refuses_a_name_without_suffix():
    database = E2eDatabase(CONFIG)
    database.name = "conserfairy"
    with pytest.raises(CommandError, match="_e2e"):
        database.recreate()


@pytest.mark.parametrize(("debug", "e2e", "production"), [(False, None, False), (True, "1", True)])
def test_command_refuses_outside_dev(monkeypatch, debug, e2e, production):
    if e2e:
        monkeypatch.setenv("E2E", e2e)
    else:
        monkeypatch.delenv("E2E", raising=False)
    with override_settings(DEBUG=debug, IS_PRODUCTION=production), pytest.raises(CommandError):
        call_command("e2e_database")


@pytest.mark.django_db
@override_settings(DEBUG=True, IS_PRODUCTION=False)
def test_recreates_an_empty_database(capsys):
    config = {**settings.DATABASES["default"], "NAME": settings.DATABASES["default"]["NAME"] + "_wp057"}
    database = E2eDatabase(config)
    database.recreate()
    database.recreate()  # idempotent: drops the previous one
    with psycopg.connect(database.url) as conn:
        assert conn.execute("SELECT count(*) FROM pg_tables WHERE schemaname = 'public'").fetchone()[0] == 0
    with psycopg.connect(database.url.rsplit("/", 1)[0] + "/postgres", autocommit=True) as conn:
        conn.execute(sql.SQL("DROP DATABASE {}").format(sql.Identifier(database.name)))
