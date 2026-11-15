"""WP-026: `seed_demo` loads the seeds and the invented example once; the example records are valid KuR records."""

import pytest
from django.core.management import call_command

from core.models import Project, Resource
from core.services.record_export import RecordExportService

pytestmark = pytest.mark.django_db

BROOCH, NECKLACE = "EX-2026-0112-D1", "EX-2026-0113-D1"


def records_by_label() -> dict[str, Resource]:
    return {
        r.data["P1_is_identified_by"]["P190_has_symbolic_content"]: r
        for r in Resource.objects.filter(project__slug="kur-example")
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
    # the full biography has no warnings, only notes (object referenced by its own ID); the short record has notes only too
    assert {i["level"] for i in records[BROOCH].issues} == {"info"}
    assert {i["code"] for i in records[BROOCH].issues} == {"reference.identifier"}
    assert all(i["level"] == "info" for i in records[NECKLACE].issues)
    # the brooch passes the completeness check; the short record does not (that is the point of the demo)
    service = RecordExportService(example)
    assert RecordExportService.shacl(service.record(records[BROOCH].local_id)).conforms
    assert not RecordExportService.shacl(service.record(records[NECKLACE].local_id)).conforms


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
