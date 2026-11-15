"""Shared helpers of the e2e management commands (WP-020, WP-057): guard and the throw-away e2e database."""

import os
from urllib.parse import quote

import psycopg
from django.conf import settings
from django.core.management.base import CommandError
from psycopg import sql

SUFFIX = "_e2e"


def require_e2e_allowed(command: str) -> None:
    """e2e commands run only outside production, with DEBUG=True or E2E=1."""
    if settings.IS_PRODUCTION or not (settings.DEBUG or os.environ.get("E2E") == "1"):
        raise CommandError(f"{command} runs only outside production with DEBUG=True or E2E=1.")


class E2eDatabase:
    """The sibling of the configured database whose name ends in `_e2e`; recreated at the start of every e2e run."""

    def __init__(self, config: dict | None = None):
        self.config = config or settings.DATABASES["default"]
        base = self.config["NAME"]
        self.name = base if base.endswith(SUFFIX) else base + SUFFIX

    @property
    def url(self) -> str:
        c = self.config
        auth = quote(c.get("USER") or "", safe="")
        if c.get("PASSWORD"):
            auth += ":" + quote(c["PASSWORD"], safe="")
        host = c.get("HOST") or "127.0.0.1"
        port = f":{c['PORT']}" if c.get("PORT") else ""
        return f"postgres://{auth}@{host}{port}/{quote(self.name, safe='')}"

    def recreate(self) -> None:
        if not self.name.endswith(SUFFIX):
            raise CommandError(f"Refusing to drop {self.name!r}: the e2e database name must end in {SUFFIX!r}.")
        c = self.config
        params = {
            "dbname": "postgres",
            "user": c.get("USER"),
            "password": c.get("PASSWORD"),
            "host": c.get("HOST") or "127.0.0.1",
            "port": c.get("PORT") or None,
        }
        with psycopg.connect(**{k: v for k, v in params.items() if v}, autocommit=True) as conn:
            name = sql.Identifier(self.name)
            conn.execute(sql.SQL("DROP DATABASE IF EXISTS {} WITH (FORCE)").format(name))
            conn.execute(sql.SQL("CREATE DATABASE {}").format(name))
