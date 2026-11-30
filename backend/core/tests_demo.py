"""WP-026: `seed_demo` loads the seeds and the invented example once; the example records are valid KuR records."""

from collections import Counter

import pytest
from django.conf import settings
from django.core.management import call_command
from pyshacl import validate
from rdflib import Graph
from rdflib.namespace import SH

from core.models import Organisation, Project, Resource
from core.services.identifiers import UriBuilder
from core.services.profile_tree import HERE, PART, THERE, local_name, relation
from core.services.record_export import SEVERITY, RecordExportService
from core.services.records import RecordService

pytestmark = pytest.mark.django_db

BROOCH, NECKLACE = "EX-2026-0112", "EX-2026-0113"
KUR = "https://www.w3id.org/conservation/terms/ontology/"


def example_records():
    return Resource.objects.filter(project__slug="kur-example")


def records_by_label() -> dict[str, Resource]:
    """The object records (the hub, WP-182) by their identification number."""
    return {
        r.data["hatKennzeichnungsnummer"]["P190_has_symbolic_content"]: r
        for r in example_records().filter(type=KUR + "Objekt")
    }


def of_class(name: str) -> list[Resource]:
    return list(example_records().filter(type=KUR + name))


def test_seed_demo_is_idempotent_and_the_example_is_valid():
    call_command("seed_demo")
    call_command("seed_demo")  # second run changes nothing
    slugs = set(Project.objects.values_list("slug", flat=True))
    assert {"conservation-thesaurus", "kur-data-model", "kur-form", "kur-example"} <= slugs
    example = Project.objects.get(slug="kur-example")
    assert example.visibility == "public" and example.memberships.count() == 0  # seeds have no owner (Q4)
    assert example.pinned_profile_release.project.slug == "kur-form"
    records = records_by_label()
    assert set(records) == {BROOCH, NECKLACE}
    # the full biography has no hints at all (things are linked as records, WP-161); the short record has notes only
    assert records[BROOCH].issues == []
    assert records[NECKLACE].issues and all(i["level"] == "warning" for i in records[NECKLACE].issues)
    # the brooch passes the completeness check; the short record gets hints (that is the point of the demo)
    service = RecordExportService(example)
    brooch = RecordExportService.shacl(service.record(records[BROOCH].local_id))
    assert brooch.conforms and brooch.results == []
    assert RecordExportService.shacl(service.record(records[NECKLACE].local_id)).results


def leaves(report: Graph) -> list:
    """The results that say what is wrong: a section's (`sh:node`) result carries the outer shape's severity and lists its
    inner results as `sh:detail`; those count (Q172 a: sections as nested `sh:property` later)."""
    return [r for r in report.subjects(SH.resultSeverity, None) if (r, SH.detail, None) not in report]


def test_an_outside_validator_on_the_seed_shapes_agrees_with_the_app():
    """WP-218 (Q171): pyshacl on `kur-shapes.ttl` itself gives every example record the levels of the app's check."""
    call_command("seed_demo")
    example = Project.objects.get(slug="kur-example")
    (intervention, *_) = of_class("Eingriff")  # free text in a mandatory term field: a hint, not a violation (ADR-0021)
    RecordService(example).update(
        intervention.local_id, {**intervention.data, "technik": [{"text": "Rust"}]}, intervention.updated_at
    )
    seed = Graph().parse(settings.FIXTURES_DIR / "seeds" / "kur-shapes.ttl")
    service = RecordExportService(example)
    levels = set()
    for record in example_records():
        writer = service.record(record.local_id)
        app = {r["severity"] for r in RecordExportService.shacl(writer).results}
        shapes = RecordExportService.targeted(RecordExportService.for_records(Graph() + seed), writer)
        _, report, _ = validate(writer.graph, shacl_graph=shapes, inference="none", allow_warnings=True)
        outside = {SEVERITY[report.value(r, SH.resultSeverity)] for r in leaves(report)}
        assert outside == app, record.data.get("hatKennzeichnungsnummer", record.local_id)
        levels |= app
    assert levels == {"warning"}  # the short record's hints; nothing is wrong in the example


def test_the_example_lives_in_the_invented_demo_organisation(settings):
    """WP-185 D1, D2: `seed_demo` creates the invented organisation without an admin; the example project belongs to it, so its
    records have `BASE_URI/werkstatt/kur-example/<notation>` addresses; the standard seeds stay personal projects."""
    call_command("seed_demo")
    call_command("seed_demo")
    organisation = Organisation.objects.get(segment="werkstatt")
    assert organisation.name["en"].endswith("(invented)") and organisation.identifiers == []
    assert organisation.memberships.count() == 0
    example = Project.objects.get(slug="kur-example")
    assert example.organisation == organisation
    assert set(
        Project.objects.filter(slug__in=["conservation-thesaurus", "kur-data-model", "kur-form"]).values_list(
            "organisation", flat=True
        )
    ) == {None}
    record = records_by_label()[BROOCH]
    assert UriBuilder().resource_uri(record) == f"{settings.BASE_URI}werkstatt/kur-example/{record.local_id}"


def test_seed_example_without_its_organisation_does_nothing(settings):
    call_command("seed_cidoc")
    seeds = settings.FIXTURES_DIR / "seeds"
    call_command("seed_vocabulary", str(seeds / "conservationthesaurus.ttl"), slug="conservation-thesaurus")
    call_command("seed_ontology", str(seeds / "kur-ontologie.ttl"), slug="kur-data-model")
    call_command("seed_profile", str(seeds / "kur-shapes.ttl"), slug="kur-form")
    call_command("seed_example")
    assert not Project.objects.filter(slug="kur-example").exists()


def relations(form: dict, pages: set) -> set[tuple[str, str]]:
    """(target, relation) of the entity fields of `form` (WP-227 D1)."""
    return {(local_name(f["target_class"]), relation(f, pages)) for f in form["fields"] if f["value_kind"] == "entity"}


def test_the_kur_form_turns_around_the_object_and_the_example_has_records_on_each_page():
    """WP-161, WP-182: the KuR form is a set of class forms linked by relations; the object is the hub and lists
    the documentations and activities; the example has records on every page. No page is a start page (WP-172): the object
    is the first in page order."""
    call_command("seed_demo")
    profile = Project.objects.get(slug="kur-form").profile
    forms = {local_name(form["class"]): form for form in profile.class_forms}
    assert profile.class_forms[0] is forms["Objekt"]
    pages = {form["class"] for form in profile.class_forms}

    def nestings(name: str) -> set[tuple[str, str]]:
        return relations(forms[name], pages)

    lists = {
        "Dokumentation",
        "Zustandserfassung",
        "Erhaltungsmassnahme",
        "Untersuchung",
        "Monitoring",
        "Probennahme",
        "Gefaehrdungsbewertung",
        "Erhaltungskonzept",
    }
    assert {(name, THERE) for name in lists} <= nestings("Objekt")
    sections = {"KonservatorischeBedingungen", "Umgangsempfehlungen", "Lagerungsphase", "Herstellung", "Eingang"}
    assert {(name, PART) for name in sections} <= nestings("Objekt")
    # D3: the measure stores its interventions and the sampling its sample (the properties run that way)
    assert {("Eingriff", HERE), ("Erhaltungskonzept", HERE)} <= nestings("Erhaltungsmassnahme")
    assert ("Erhaltungsmassnahme", THERE) in nestings("Eingriff")
    assert ("Probe", HERE) in nestings("Probennahme")
    assert ("Untersuchung", THERE) in nestings("Probe")  # D9: a sample lists its examinations
    # the documentation keeps the record metadata; of the pages it links only the object (besides persons, institutions)
    linked = {t for t, kind in nestings("Dokumentation") if kind in (HERE, THERE)}
    assert linked - {"Person", "Einrichtung"} == {"Objekt"}
    pages = Counter(local_name(r.type) for r in example_records())
    assert set(pages) == set(forms)  # a record on each page
    assert (pages["Objekt"], pages["Dokumentation"], pages["Erhaltungsmassnahme"], pages["Eingriff"]) == (2, 2, 1, 3)


def test_the_example_links_its_records_through_the_object():
    """WP-182 D4, D9: every linked-list child links its object; the intervention follows the concept; the brooch has a
    production and a receipt, and its sampling has a sample with an examination of its own."""
    call_command("seed_demo")
    objects = {r.local_id: label for label, r in records_by_label().items()}
    for name, key in (
        ("Dokumentation", "dokumentiertesObjekt"),
        ("Zustandserfassung", "erfasstesObjekt"),
        ("Erhaltungsmassnahme", "behandeltesObjekt"),
        ("Monitoring", "ueberwachtesObjekt"),
        ("Probennahme", "beprobtesObjekt"),
        ("Gefaehrdungsbewertung", "bewertetesObjekt"),
        ("Erhaltungskonzept", "geplantesObjekt"),
    ):
        assert all(r.data[key]["ref"] in objects for r in of_class(name)), name
    brooch = records_by_label()[BROOCH]
    assert brooch.data["^hergestelltesObjekt"]["technik"] and brooch.data["^erworbenesObjekt"]["P4_has_time-span"]
    (intervention,) = of_class("Erhaltungsmassnahme")
    concepts = {r.local_id: r for r in of_class("Erhaltungskonzept")}
    assert concepts[intervention.data["umgesetztesKonzept"]["ref"]].data["geplantesObjekt"]["ref"] == brooch.local_id
    (sampling,) = of_class("Probennahme")
    (sample,) = of_class("Probe")
    assert sampling.data["entnommeneProbe"]["ref"] == sample.local_id
    assert {link["ref"] for link in intervention.data["hatEingriff"]} == {r.local_id for r in of_class("Eingriff")}
    examinations = of_class("Untersuchung")
    assert [e for e in examinations if e.data.get("untersuchteProbe", {}).get("ref") == sample.local_id]
    assert sum(1 for e in examinations if e.data.get("untersuchtesObjekt", {}).get("ref") == brooch.local_id) == 2


def test_seed_demo_reads_the_fixtures_dir(settings, tmp_path):
    """WP-106: the image has the fixtures at FIXTURES_DIR=/fixtures and no source tree; seed_demo reads only that directory."""
    import shutil
    from pathlib import Path

    repo_fixtures = Path(__file__).resolve().parents[2] / "fixtures"
    for part in ("seeds", "examples"):
        shutil.copytree(repo_fixtures / part, tmp_path / part)
    settings.FIXTURES_DIR = tmp_path
    call_command("seed_demo")
    assert {"conservation-thesaurus", "kur-data-model", "kur-form", "kur-example"} <= set(
        Project.objects.values_list("slug", flat=True)
    )
    assert set(records_by_label()) == {BROOCH, NECKLACE}


def test_seed_demo_without_fixtures_in_the_fixtures_dir_fails(settings, tmp_path):
    from django.core.management import CommandError

    settings.FIXTURES_DIR = tmp_path
    with pytest.raises((CommandError, FileNotFoundError)):
        call_command("seed_demo")
