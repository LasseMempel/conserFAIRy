"""Install an ontology from an RDF file (WP-015), e.g. the KuR ontology. Idempotent: an existing slug is left alone."""

from core.management.seed import SeedCommand
from core.services.importers.ontology import OntologyImportService


class Command(SeedCommand):
    help = "Import an OWL/RDFS file as a frozen, continued or reused ontology project (no owner; superusers manage it, Q4)."
    service = OntologyImportService
    modes = ("frozen", "continued", "reused")

    def summary(self, report: dict) -> str:
        unresolved = [i["iri"] for i in report["imports"] if i["status"] == "unresolved"]
        properties = report["object_properties"] + report["datatype_properties"]
        text = f"{report['classes']} classes and {properties} properties"
        return text + (f"; unresolved imports: {', '.join(unresolved)}" if unresolved else "")
