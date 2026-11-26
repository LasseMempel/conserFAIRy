"""WP-099: a profile moves to a newer release of its data model (UpgradeCheck by URI, Q80), and the Q80 fix in the profile import."""

import pytest
from django.conf import settings

from core.models import Membership, Project, Release
from core.services.errors import Conflict, Invalid
from core.services.importers.ontology import OntologyImportService
from core.services.importers.profile import ProfileImportService
from core.services.profiles import ProfileService
from core.services.releases import ReleaseService
from core.services.resources import ResourceService
from core.services.upgrades import UpgradeCheck
from core.testing import call, client_for
from core.testing.profiles import EX, ONTOLOGY, import_profile, platform_ontology, ttl

NAME = {"en": "Name", "de": "Name"}


@pytest.fixture(autouse=True)
def _offline(no_network):
    """Parsers never fetch (ADR-0018)."""


@pytest.fixture
def setup(world):
    """An editable ontology `onto` (releases 1.0 and 2, `Obj` deprecated in 2) and a private profile `prof` on 1.0."""
    users, _ = world
    onto, _ = OntologyImportService(users["owner"]).run(
        ONTOLOGY.encode(), "o.ttl", "onto", "continued", visibility="public", addresses="file"
    )
    prof, _ = import_profile(users["owner"], slug="prof", mode="continued")
    ResourceService(onto, users["owner"]).deprecate(EX + "Obj")
    ReleaseService(users["owner"]).create(onto, "2")
    for role in ("viewer", "contributor", "editor"):
        Membership.objects.create(project=prof, user=users[role], role=role)
    return users, prof


def move(setup, version="2", dry_run=False, actor="editor", revision=None):
    users, prof = setup
    prof.refresh_from_db()
    return ProfileService(users[actor]).use_ontology_release(
        prof, version, prof.revision if revision is None else revision, dry_run
    )


def without_name() -> None:
    """Release 2 lacks `name` (as after a reused element was removed, B7); snapshots are edited only in tests."""
    release = Release.objects.get(project__slug="onto", version="2")
    snapshot = {
        **release.snapshot,
        "resources": [r for r in release.snapshot["resources"] if r["local_id"] != EX + "name"],
    }
    Release.objects.filter(pk=release.pk).update(snapshot=snapshot)


class TestUpgradeCheck:
    def test_missing_deprecated_fine_over_two_class_forms(self, setup):  # WP-134: every class form counts
        without_name()
        onto = Project.objects.get(slug="onto")
        check = UpgradeCheck(ReleaseService.get(onto, "1.0"), ReleaseService.get(onto, "2"))
        objects = {"label": {"en": "Objects"}, "path": [{"property": "http://x/P70", "class": EX + "Part"}]}
        uses = UpgradeCheck.profile_uses(
            [
                {"class": EX + "Doc", "fields": [objects]},
                {"class": EX + "Obj", "fields": [{"label": NAME, "path": [{"property": EX + "name"}]}]},
            ]
        )
        report = check.check(uses)
        assert [(e["uri"], e["fields"]) for e in report.missing] == [(EX + "name", [NAME])]
        assert [(e["uri"], e["fields"], e["root"]) for e in report.deprecated] == [(EX + "Obj", [], True)]
        assert not report.fits
        assert EX + "Doc" not in {e["uri"] for e in report.missing + report.deprecated}  # fine
        assert "http://x/P70" not in {e["uri"] for e in report.missing}  # defined by neither release: left alone


class TestMove:
    def test_move_with_a_warning_succeeds_and_the_next_release_names_it(self, setup):
        users, prof = setup
        profile, report = move(setup, dry_run=True)
        assert profile.ontology_release.version == "1.0" and report.fits
        assert [e["label"] for e in report.deprecated] == [{"und": "Obj"}]
        assert report.deprecated[0]["fields"] == [{"en": "Objects"}]
        profile, _ = move(setup)
        assert profile.ontology_release.version == "2"
        ReleaseService(users["owner"]).create(prof, "0.2")
        assert ReleaseService.get(prof, "0.2").snapshot["profile"]["ontology"] == {"project": "onto", "version": "2"}
        assert ReleaseService.get(prof, "0.1").snapshot["profile"]["ontology"] == {"project": "onto", "version": "1.0"}

    def test_missing_property_is_refused_with_field_labels(self, setup):
        without_name()
        _, report = move(setup, dry_run=True)
        assert [e["fields"] for e in report.missing] == [[NAME]]
        with pytest.raises(Conflict) as exc:
            move(setup)
        assert exc.value.extra["report"]["missing_total"] == 1
        assert ProfileService.get(Project.objects.get(slug="prof")).ontology_release.version == "1.0"

    def test_stale_revision(self, setup):
        with pytest.raises(Conflict) as exc:
            move(setup, revision=-1)
        assert "current" in exc.value.extra

    def test_older_or_same_version_is_refused(self, setup):
        with pytest.raises(Invalid):
            move(setup, version="1.0")

    def test_frozen_profile_is_read_only(self, setup):
        users, _ = setup
        frozen, _ = import_profile(users["owner"], slug="frozen-prof", mode="frozen")
        with pytest.raises(Conflict):
            ProfileService(users["owner"]).use_ontology_release(frozen, "2", frozen.revision)


class TestApi:
    @pytest.mark.parametrize(
        "actor,expected",
        [("anonymous", 401), ("other", 404), ("viewer", 403), ("contributor", 403), ("editor", 200), ("owner", 200)],
    )
    def test_permissions(self, setup, actor, expected):
        users, prof = setup
        prof.refresh_from_db()
        response = call(
            client_for(actor, users),
            "put",
            "/api/projects/prof/profile/ontology",
            {"version": "2", "revision": prof.revision},
        )
        assert response.status_code == expected
        if expected == 200:
            assert response.json()["profile"]["ontology"] == {"project": "onto", "version": "2"}
            assert response.json()["report"]["deprecated_total"] == 1


class TestImportComparesByUri:
    def test_properties_of_a_platform_ontology_are_inside(self, world):
        """Q80: a platform ontology's snapshot holds notations; the import compares by URI."""
        users, _ = world
        project, (a, b) = platform_ontology(users["owner"], slug="kur")
        ontology = f"{settings.BASE_URI}kur"
        body = f"""<https://example.org/shapes> a cfy:Profile ; dcterms:title "P"@en ; owl:versionInfo "1" ;
    dcterms:license <https://creativecommons.org/licenses/by/4.0/> ; cfy:ontology <{ontology}> ; cfy:rootShape s:Root .
s:Root a sh:NodeShape ; sh:targetClass <{a}> ;
    sh:property [ sh:path <{b}> ; sh:name "B"@en ; sh:datatype xsd:string ; cfy:obligation cfy:optional ; sh:order 1 ] ;
    sh:property [ sh:path <{EX}name> ; sh:name "Outside"@en ; sh:datatype xsd:string ; cfy:obligation cfy:optional ; sh:order 2 ] .
"""
        _, report = ProfileImportService(users["owner"]).run(ttl(body), "p.ttl", "kur-prof", "continued", dry_run=True)
        assert report["ontology_project"] == "kur"
        assert report["properties_outside_ontology"] == [EX + "name"]
