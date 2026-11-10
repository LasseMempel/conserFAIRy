"""Create a logged-in session for browser end-to-end tests (WP-020): ORCID cannot run in Playwright.

Only a management command (no HTTP route): whoever can run it already controls the server. It still refuses to run in production
and outside DEBUG unless E2E=1 is set, so it cannot be used by accident on a deployed instance.
"""
import os
import re

from django.conf import settings
from django.contrib.auth import BACKEND_SESSION_KEY, HASH_SESSION_KEY, SESSION_KEY, get_user_model
from django.contrib.sessions.backends.db import SessionStore
from django.core.management.base import BaseCommand, CommandError

from users.models import ORCID_REGEX


class Command(BaseCommand):
    help = "Print a session cookie value for a test user (development and CI only)."

    def add_arguments(self, parser):
        parser.add_argument("--orcid", required=True)
        parser.add_argument("--name", default="E2E Test User")

    def handle(self, *args, orcid: str, name: str, **options):
        if settings.IS_PRODUCTION or not (settings.DEBUG or os.environ.get("E2E") == "1"):
            raise CommandError("e2e_session runs only outside production with DEBUG=True or E2E=1.")
        if not re.fullmatch(ORCID_REGEX, orcid):
            raise CommandError("--orcid must be an ORCID iD (0000-0000-0000-0000).")
        user, _ = get_user_model().objects.get_or_create(orcid=orcid, defaults={"username": orcid, "display_name": name})
        session = SessionStore()
        session[SESSION_KEY] = str(user.pk)
        session[BACKEND_SESSION_KEY] = settings.AUTHENTICATION_BACKENDS[0]
        session[HASH_SESSION_KEY] = user.get_session_auth_hash()
        session.create()
        self.stdout.write(session.session_key)
