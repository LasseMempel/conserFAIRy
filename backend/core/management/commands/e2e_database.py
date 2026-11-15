"""Recreate the throw-away e2e database (WP-057) and print its URL; `make e2e` migrates it and points the e2e servers at it.

Never the dev database: the name is the configured one plus `_e2e`. Same guard as `e2e_session`.
"""

from django.core.management.base import BaseCommand

from core.management.e2e import E2eDatabase, require_e2e_allowed


class Command(BaseCommand):
    help = "Drop and create <database>_e2e and print its DATABASE_URL (development and CI only)."

    def handle(self, *args, **options):
        require_e2e_allowed("e2e_database")
        database = E2eDatabase()
        database.recreate()
        self.stdout.write(database.url)
