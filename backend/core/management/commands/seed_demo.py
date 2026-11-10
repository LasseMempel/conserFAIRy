"""Everything the demo needs (WP-026): the three seeds under fixed short names and the example project. Idempotent."""
from django.conf import settings
from django.core.management import call_command
from django.core.management.base import BaseCommand

SEEDS = (
    ("seed_vocabulary", "conservationthesaurus.ttl", "conservation-thesaurus"),
    ("seed_ontology", "kur-ontologie.ttl", "kur-data-model"),
    ("seed_profile", "kur-shapes.ttl", "kur-form"),
)


class Command(BaseCommand):
    help = "Load the thesaurus, the KuR data model and the KuR form (public, frozen) and the invented example project."

    def handle(self, **options):
        seeds = settings.FIXTURES_DIR / "seeds"
        for command, file, slug in SEEDS:
            call_command(command, str(seeds / file), slug=slug, stdout=self.stdout)
        call_command("seed_example", stdout=self.stdout)
