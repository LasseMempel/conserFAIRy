"""Shared base of the seed commands (WP-014, WP-015): import a file as a public project without owner (Q4, Q18)."""
from pathlib import Path

from django.core.management.base import BaseCommand, CommandError

from core.models import Project
from core.services.errors import ServiceError
from core.services.importers.base import ProjectImportService


class SeedCommand(BaseCommand):
    """Subclasses set `service`, `modes` and `summary`. Idempotent: an existing slug is left alone."""

    service: type[ProjectImportService]
    modes: tuple[str, ...]

    def summary(self, report: dict) -> str:
        raise NotImplementedError

    def add_arguments(self, parser):
        parser.add_argument("file")
        parser.add_argument("--slug", required=True)
        parser.add_argument("--mode", choices=self.modes, default="frozen")
        parser.add_argument("--namespace", default=None)
        parser.add_argument("--visibility", choices=["public", "private"], default="public")  # seeds are public (Q18)

    def handle(self, file: str, slug: str, mode: str, namespace: str | None, visibility: str, **options):
        if Project.objects.filter(slug=slug).exists():
            self.stdout.write(f"Project {slug!r} exists; nothing to do.")
            return
        path = Path(file)
        try:
            _, report = self.service().run(path.read_bytes(), path.name, slug, mode, namespace, visibility)
        except ServiceError as exc:
            raise CommandError("\n".join([exc.message, *exc.errors])) from None
        self.stdout.write(f"Imported {self.summary(report)} into {slug!r} ({mode}, version {report['version']}).")
        if report["dropped_literal_links"]:
            self.stdout.write(f"Dropped {len(report['dropped_literal_links'])} literal links (see the import report).")
