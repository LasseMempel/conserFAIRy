"""WP-026: `seed_demo` loads the seeds and the invented example once; the example records are valid KuR records."""

from collections import Counter

import pytest
from django.core.management import call_command

from core.models import Project, Resource
from core.services.record_export import RecordExportService

pytestmark = pytest.mark.django_db

BROOCH, NECKLACE = "EX-2026-0112-D1", "EX-2026-0113-D1"


def example_records():
    return Resource.objects.filter(project__slug="kur-example")


def records_by_label() -> dict[str, Resource]:
    """The documentation records (default page) by their identifier."""
    default = Project.objects.get(slug="kur-form").profile.default_class
    return {
        r.data["P1_is_identified_by"]["P190_has_symbolic_content"]: r for r in example_records().filter(type=default)
    }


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
    assert records[NECKLACE].issues and all(i["level"] == "info" for i in records[NECKLACE].issues)
    # the brooch passes the completeness check; the short record does not (that is the point of the demo)
    service = RecordExportService(example)
    assert RecordExportService.shacl(service.record(records[BROOCH].local_id)).conforms
    assert not RecordExportService.shacl(service.record(records[NECKLACE].local_id)).conforms


def test_the_kur_form_has_pages_and_the_example_records_on_each():
    """WP-161: the KuR form is a set of class forms with relation modes; the example has records on every page."""
    call_command("seed_demo")
    profile = Project.objects.get(slug="kur-form").profile
    forms = {form["word"]: form for form in profile.class_forms}
    assert profile.default_class.endswith("/Dokumentation") and forms["documentation"]["class"] == profile.default_class
    modes = {
        (f["target_class"].rsplit("/", 1)[-1], f["nesting"])
        for f in forms["documentation"]["fields"]
        if f.get("nesting")
    }
    assert {("Objekt", "reference"), ("Erhaltungsmassnahme", "list"), ("Zustandserfassung", "list")} <= modes
    assert ("Eingriff", "list") in {
        (f["target_class"].rsplit("/", 1)[-1], f["nesting"])
        for f in forms["intervention"]["fields"]
        if f.get("nesting")
    }
    words = {form["class"]: word for word, form in forms.items()}
    pages = Counter(words[r.type] for r in example_records())
    assert set(pages) == set(forms)  # a record on each page
    assert (pages["documentation"], pages["object"], pages["intervention"], pages["treatment"]) == (2, 2, 1, 3)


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
