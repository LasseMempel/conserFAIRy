"""Everything the demo needs (WP-026): CIDOC CRM and its extensions (WP-120), the three seeds under fixed short names, the
invented demo organisation and the example project in it (WP-185). Idempotent."""

from django.conf import settings
from django.core.management import call_command
from django.core.management.base import BaseCommand

from core.models import Organisation
from core.schemas.organisations import OrganisationIn
from core.services.organisations import OrganisationService

SEEDS = (
    ("seed_vocabulary", "conservationthesaurus.ttl", "conservation-thesaurus"),
    ("seed_ontology", "kur-ontologie.ttl", "kur-data-model"),
    ("seed_profile", "kur-shapes.ttl", "kur-form"),
)
# Invented like the example data (WP-185 D1); no admin: whoever runs the demo adds themselves with `create_organisation --admin`.
DEMO_ORGANISATION = {
    "segment": "werkstatt",
    "name": {
        "de": "Restaurierungswerkstatt Beispielstadt (erfunden)",
        "en": "Conservation workshop Exampletown (invented)",
    },
    "identifiers": [],
}


class Command(BaseCommand):
    help = (
        "Load CIDOC CRM with its extensions, the thesaurus, the KuR data model and the KuR form (public, frozen), the invented "
        "demo organisation and the invented example project in it."
    )

    def handle(self, **options):
        call_command("seed_cidoc", stdout=self.stdout)  # first: the KuR data model builds on CRM (ADR-0029)
        seeds = settings.FIXTURES_DIR / "seeds"
        for command, file, slug in SEEDS:
            call_command(command, str(seeds / file), slug=slug, stdout=self.stdout)
        self._organisation()
        call_command("seed_example", stdout=self.stdout)

    def _organisation(self) -> None:
        """The demo organisation, created like `manage.py create_organisation` does (validated, through the service)."""
        if Organisation.objects.filter(segment=DEMO_ORGANISATION["segment"]).exists():
            return
        OrganisationService().create(OrganisationIn(**DEMO_ORGANISATION).model_dump())
        self.stdout.write(f"Created organisation {DEMO_ORGANISATION['segment']!r}.")
