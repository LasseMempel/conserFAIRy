"""Everything the demo needs (WP-026): CIDOC CRM and its extensions (WP-120), the three seeds under fixed short names and the
example project. Idempotent."""

from django.conf import settings
from django.core.management import call_command
from django.core.management.base import BaseCommand

SEEDS = (
    ("seed_vocabulary", "conservationthesaurus.ttl", "conservation-thesaurus"),
    ("seed_ontology", "kur-ontologie.ttl", "kur-data-model"),
    ("seed_profile", "kur-shapes.ttl", "kur-form"),
)


class Command(BaseCommand):
    help = (
        "Load CIDOC CRM with its extensions, the thesaurus, the KuR data model and the KuR form (public, frozen) and the "
        "invented example project."
    )

    def handle(self, **options):
        call_command("seed_cidoc", stdout=self.stdout)  # first: the KuR data model builds on CRM (ADR-0029)
        seeds = settings.FIXTURES_DIR / "seeds"
        for command, file, slug in SEEDS:
            call_command(command, str(seeds / file), slug=slug, stdout=self.stdout)
        call_command("seed_example", stdout=self.stdout)
