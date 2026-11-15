"""CIDOC CRM and its extensions as public frozen ontologies (WP-120, ADR-0029 § 1). Idempotent.

Each file goes through `seed_ontology` in a fixed order; imports whose target came later (CRMinf → CRMsci) are linked in a second
pass, where the versions that are not shipped get the shipped release named in `INSTEAD` (Q110: set by hand, the importer never guesses). The six FORTH files are CC BY 4.0 (stated in their comments, not as `dcterms:license`); CPM states no licence (Q93 b).
"""

from django.conf import settings
from django.core.management import call_command
from django.core.management.base import BaseCommand

from core.models import Project
from core.services.importers.ontology import OntologyImportService

CC_BY = "https://creativecommons.org/licenses/by/4.0/"
SEEDS = (  # (file, slug, licence); a project imports only the ones before it, except the second pass
    ("CIDOC_CRM_v7.1.3.rdf", "cidoc-crm", CC_BY),
    ("CRMinf_v1.2.1.rdf", "crminf", CC_BY),
    ("CRMsci_v3.2.rdf", "crmsci", CC_BY),
    ("CRMdig_v5.0.rdf", "crmdig", CC_BY),
    ("CRMarchaeo_v2.1.1.rdf", "crmarchaeo", CC_BY),
    ("CRMtex_v2.0.rdf", "crmtex", CC_BY),
    ("CPM.rdf", "cpm", None),
)
# owl:imports of unshipped versions (CRMarchaeo, CRMtex) → the ontology whose latest release stands in
INSTEAD = {
    "http://www.cidoc-crm.org/cidoc-crm/7.1.2/": "http://www.cidoc-crm.org/cidoc-crm/",
    "http://www.cidoc-crm.org/extensions/crmsci/2.0/": "http://www.cidoc-crm.org/extensions/crmsci/",
}


class Command(BaseCommand):
    help = "Load CIDOC CRM 7.1.3, CRMinf, CRMsci, CRMdig, CRMarchaeo, CRMtex and CPM as public, frozen ontologies."

    def handle(self, **options):
        folder = settings.FIXTURES_DIR / "seeds" / "cidoc"
        for file, slug, license in SEEDS:
            call_command("seed_ontology", str(folder / file), slug=slug, license=license, stdout=self.stdout)
        service = OntologyImportService()
        for project in Project.objects.filter(slug__in=[slug for _, slug, _ in SEEDS]):
            unresolved = [
                e["iri"] for e in (project.import_report or {}).get("imports", []) if e["status"] == "unresolved"
            ]
            for release in service.link_imports(project, unresolved, INSTEAD) if unresolved else []:
                self.stdout.write(f"{project.slug!r} now imports {release.project.slug!r} {release.version}.")
