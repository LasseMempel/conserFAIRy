"""Install a vocabulary from an RDF file (WP-014), e.g. the seed thesaurus. Idempotent: an existing slug is left alone."""

from core.management.seed import SeedCommand
from core.services.importers.vocabulary import VocabularyImportService


class Command(SeedCommand):
    help = "Import a SKOS vocabulary file as a frozen or continued project (no owner; superusers manage it, Q4)."
    service = VocabularyImportService
    modes = ("frozen", "continued")

    def summary(self, report: dict) -> str:
        return f"{report['concepts']} concepts"
