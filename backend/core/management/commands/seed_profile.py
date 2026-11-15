"""Install a profile from a SHACL file (WP-016), e.g. the KuR profile. Its ontology must be installed first (seed_ontology)."""

from core.management.seed import SeedCommand
from core.services.importers.profile import ProfileImportService


class Command(SeedCommand):
    help = "Import a SHACL profile file as a frozen or continued profile project (no owner; superusers manage it, Q4)."
    service = ProfileImportService
    modes = ("frozen", "continued")

    def summary(self, report: dict) -> str:
        return f"{report['fields']} fields in {report['groups']} groups ({report['bindings']} bindings)"
