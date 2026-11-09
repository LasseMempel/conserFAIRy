"""Install a vocabulary from an RDF file (WP-014), e.g. the seed thesaurus. Idempotent: an existing slug is left alone."""
from pathlib import Path

from django.core.management.base import BaseCommand, CommandError

from core.models import Project
from core.services.errors import ServiceError
from core.services.importers.vocabulary import VocabularyImportService


class Command(BaseCommand):
    help = "Import a SKOS vocabulary file as a frozen or continued project (no owner; superusers manage it, Q4)."

    def add_arguments(self, parser):
        parser.add_argument("file")
        parser.add_argument("--slug", required=True)
        parser.add_argument("--mode", choices=["frozen", "continued"], default="frozen")
        parser.add_argument("--namespace", default=None)
        parser.add_argument("--visibility", choices=["public", "private"], default="public")  # seeds are public (Q18)

    def handle(self, file: str, slug: str, mode: str, namespace: str | None, visibility: str, **options):
        if Project.objects.filter(slug=slug).exists():
            self.stdout.write(f"Project {slug!r} exists; nothing to do.")
            return
        path = Path(file)
        try:
            _, report = VocabularyImportService().run(path.read_bytes(), path.name, slug, mode, namespace, visibility)
        except ServiceError as exc:
            raise CommandError("\n".join([exc.message, *exc.errors])) from None
        self.stdout.write(f"Imported {report['concepts']} concepts into {slug!r} ({mode}, version {report['version']}).")
        if report["dropped_literal_links"]:
            self.stdout.write(f"Dropped {len(report['dropped_literal_links'])} literal links (see the import report).")
