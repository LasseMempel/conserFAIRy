"""WP-120: CIDOC CRM and its extensions as shipped ontologies (real files in fixtures/seeds/cidoc/, ADR-0029 § 1)."""

from pathlib import Path

import pytest
from django.conf import settings
from django.core.management import CommandError, call_command
from rdflib import RDFS, Graph, URIRef

from core.models import Project, Release, Resource, ResourceLink
from core.schemas.owl import SUB_CLASS_OF
from core.services.connections import ProjectConnections
from core.services.importers.edition import EditionImportService

pytestmark = pytest.mark.django_db

CRM = "http://www.cidoc-crm.org/cidoc-crm/"
CC_BY = "https://creativecommons.org/licenses/by/4.0/"
SLUGS = ("cidoc-crm", "crminf", "crmsci", "crmdig", "crmarchaeo", "crmtex", "cpm")
COUNTS = {  # classes, properties per file (as the files give them)
    "cidoc-crm": (76, 309),
    "crminf": (14, 52),
    "crmsci": (28, 77),
    "crmdig": (14, 43),
    "crmarchaeo": (10, 59),
    "crmtex": (14, 34),
    "cpm": (52, 168),
}


@pytest.fixture(autouse=True)
def _offline(no_network):
    """The files name each other in owl:imports; nothing is fetched."""


@pytest.fixture
def seeded():
    call_command("seed_cidoc")
    return {p.slug: p for p in Project.objects.filter(slug__in=SLUGS)}


def imported(project: Project) -> dict[str, str]:
    return dict(project.imports.values_list("project__slug", "version"))


def test_seven_public_frozen_ontologies_and_idempotent(seeded):
    assert set(seeded) == set(SLUGS)
    for slug, project in seeded.items():
        assert (project.kind, project.origin, project.visibility, project.memberships.count()) == (
            "ontology",
            "frozen",
            "public",
            0,
        )
        report = project.import_report
        assert (report["classes"], report["object_properties"] + report["datatype_properties"]) == COUNTS[slug], slug
        assert (project.license or None) == (None if slug == "cpm" else CC_BY), slug
    before = (
        Project.objects.count(),
        Release.objects.count(),
        Resource.objects.count(),
        ResourceLink.objects.count(),
        {slug: imported(p) for slug, p in seeded.items()},
    )
    call_command("seed_cidoc")
    after = (
        Project.objects.count(),
        Release.objects.count(),
        Resource.objects.count(),
        ResourceLink.objects.count(),
        {slug: imported(p) for slug, p in seeded.items()},
    )
    assert after == before


def test_crm_title_version_and_version_iri(seeded):
    crm = seeded["cidoc-crm"]
    release = crm.releases.get()
    assert crm.title == {"und": "cidoc-crm"}  # the file has no title or label: its short name, as it is
    assert (release.version, release.version_iri, crm.license) == ("7.1.3", CRM + "7.1.3/", CC_BY)
    assert crm.metadata["versionInfo"] == "RDFs Implementation (February 2024) of CIDOC-CRM 7.1.3"  # D3
    assert crm.import_report["version_source"] == "versionIRI"
    cpm = seeded["cpm"]
    assert (cpm.releases.get().version, cpm.import_report["version_source"], cpm.import_report["license"]["found"]) == (
        "1",
        "default",
        "unknown",
    )


def test_imports_with_the_cycle_and_other_versions(seeded):
    assert imported(seeded["crmsci"]) == {"cidoc-crm": "7.1.3", "crminf": "1.2.1"}
    assert imported(seeded["crminf"]) == {"cidoc-crm": "7.1.3", "crmsci": "3.2"}  # second pass
    assert imported(seeded["crmarchaeo"]) == {"cidoc-crm": "7.1.3", "crmsci": "3.2"}
    entries = {e["iri"]: e for e in seeded["crmarchaeo"].import_report["imports"]}
    assert entries[CRM + "7.1.2/"] == {
        "iri": CRM + "7.1.2/",
        "status": "other_version",
        "project": "cidoc-crm",
        "version": "7.1.3",
    }
    assert {e["status"] for e in seeded["crminf"].import_report["imports"]} == {"resolved"}
    assert imported(seeded["cpm"]) == {"cidoc-crm": "7.1.3", "crmsci": "3.2", "crminf": "1.2.1"}
    sci, inf = seeded["crmsci"], seeded["crminf"]
    assert ProjectConnections(sci).project_ids() >= {inf.pk} and ProjectConnections(inf).project_ids() >= {
        sci.pk
    }  # terminates


def test_the_longest_crm_comment_is_shortened_at_a_paragraph_end(seeded):
    graph = Graph().parse(Path(settings.FIXTURES_DIR) / "seeds" / "cidoc" / "CIDOC_CRM_v7.1.3.rdf", format="xml")
    original = str(graph.value(URIRef(CRM), RDFS.comment))
    assert len(original) > 10_000
    crm = seeded["cidoc-crm"]
    stored = crm.metadata["comment"]["en"][0]
    assert stored.endswith(" …") and len(stored) <= 2_002
    kept = stored.removesuffix(" …")
    assert original.startswith(kept) and original[len(kept) :].lstrip(" ").startswith("\n\n")
    assert (crm.import_report["shortened_texts"], crm.import_report["shortened_texts_total"]) == ([CRM], 1)


def test_an_edition_of_the_crm_file_over_itself_changes_nothing(seeded):
    content = (Path(settings.FIXTURES_DIR) / "seeds" / "cidoc" / "CIDOC_CRM_v7.1.3.rdf").read_bytes()
    report = EditionImportService().run(seeded["cidoc-crm"], content, "crm.rdf", version="7.1.4", dry_run=True)
    edition = report["edition"]
    assert [edition[k]["total"] for k in ("added", "changed", "reactivated", "removed")] == [0, 0, 0, 0]
    assert edition["unchanged"] == 76 + 309


def test_kur_builds_on_crm_after_seed_demo():
    call_command("seed_demo")
    kur, crm = Project.objects.get(slug="kur-data-model"), Project.objects.get(slug="cidoc-crm")
    assert crm.releases.get() in kur.imports.all()
    change = kur.resources.get(local_id="https://www.w3id.org/conservation/terms/ontology/Datensatzaenderung")
    link = change.links_out.get(property=SUB_CLASS_OF, target_uri=CRM + "E7_Activity")
    assert link.target.project == crm


def test_a_licence_that_is_no_web_address_is_refused():
    """Review WP-120: `--license` is validated like a licence in the file, before anything is imported."""
    with pytest.raises(CommandError, match="not a web address"):
        call_command(
            "seed_ontology",
            str(settings.FIXTURES_DIR / "seeds" / "cidoc" / "CPM.rdf"),
            slug="cpm",
            license="javascript:alert(1)",
        )
    assert not Project.objects.filter(slug="cpm").exists()
