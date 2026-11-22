"""WP-013: releases — determinism, immutability, published vs. unpublished deletes, frozen guard, permissions."""

import time

import pytest
from rdflib import Graph

from core.services.importers.skos import SkosMapper
from core.models import ImmutableRelease, Project, Release
from core.services.errors import Conflict, Invalid
from core.services.releases import ReleaseService
from core.services.resources import ResourceService
from core.testing import ACTORS, call, client_for, expected_view, expected_write

RELEASES = "/api/projects/{slug}/releases"


@pytest.fixture
def seeded(world):
    users, projects = world
    for project in projects.values():
        service = ResourceService(project)
        service.create("skos:Concept", "BBBBBB", {"prefLabel": {"de": "B"}})
        service.create("skos:Concept", "AAAAAA", {"prefLabel": {"de": "A"}, "broader": {"ref": "BBBBBB"}})
    return users, projects


def download(client, slug: str, version: str):
    return client.get(f"/api/projects/{slug}/releases/{version}")


class TestService:
    def test_snapshot_is_sorted_and_marks_the_project_released(self, seeded):
        users, projects = seeded
        release = ReleaseService(users["editor"]).create(projects["private"], "1")
        assert [r["local_id"] for r in release.snapshot["resources"]] == ["AAAAAA", "BBBBBB"]
        assert release.snapshot["project"]["slug"] == "private-vocab"
        assert Project.objects.get(pk=projects["private"].pk).status == "released"

    def test_two_releases_of_the_same_state_are_byte_identical(self, seeded):
        users, projects = seeded
        service = ReleaseService(users["editor"])
        service.create(projects["private"], "1")
        service.create(projects["private"], "1.1")
        owner = client_for("owner", users)
        assert download(owner, "private-vocab", "1").content == download(owner, "private-vocab", "1.1").content

    def test_releases_are_immutable(self, seeded):
        users, projects = seeded
        release = ReleaseService().create(projects["private"], "1")
        release.version = "2"
        with pytest.raises(ImmutableRelease):
            release.save()

    @pytest.mark.parametrize("version", ["", "-1", ".1", "1 0", "1\n", "v/1", "a" * 51, "1_0"])
    def test_invalid_version(self, seeded, version):
        _, projects = seeded
        with pytest.raises(Invalid):
            ReleaseService().create(projects["private"], version)

    def test_duplicate_version_is_a_conflict(self, seeded):
        _, projects = seeded
        ReleaseService().create(projects["private"], "2026-11")
        with pytest.raises(Conflict):
            ReleaseService().create(projects["private"], "2026-11")

    def test_staging_project_cannot_be_released(self, seeded):
        _, projects = seeded
        Project.objects.filter(pk=projects["private"].pk).update(status="staging")
        projects["private"].refresh_from_db()
        with pytest.raises(Conflict):
            ReleaseService().create(projects["private"], "1")

    def test_published_resource_is_deprecated_not_deleted(self, seeded):
        _, projects = seeded
        service = ResourceService(projects["private"])
        service.create("skos:Concept", "CCCCCC", {"prefLabel": {"de": "C"}})
        ReleaseService().create(projects["private"], "1")
        service.create("skos:Concept", "DDDDDD", {"prefLabel": {"de": "D"}})
        with pytest.raises(Conflict, match="deprecate"):
            service.delete("CCCCCC")
        service.delete("DDDDDD")  # not in any release yet
        assert service.deprecate("CCCCCC").status == "deprecated"


class TestFrozen:
    @pytest.fixture
    def frozen(self, seeded):
        _, projects = seeded
        project = projects["private"]
        Project.objects.filter(pk=project.pk).update(origin="frozen")
        project.refresh_from_db()
        return ResourceService(project)

    @pytest.mark.parametrize(
        "write",
        [
            lambda s: s.create("skos:Concept", None, {"prefLabel": {"de": "x"}}),
            lambda s: s.update("AAAAAA", {"prefLabel": {"de": "x"}}),
            lambda s: s.deprecate("AAAAAA"),
            lambda s: s.delete("AAAAAA"),
        ],
    )
    def test_resource_writes_are_refused(self, frozen, write):
        with pytest.raises(Conflict, match="read-only"):
            write(frozen)

    def test_only_the_base_release_is_possible(self, frozen):
        with pytest.raises(Conflict):
            ReleaseService().create(frozen.project, "2")
        assert ReleaseService().create_base(frozen.project).version == "1"

    def test_api_write_returns_409_even_for_the_owner(self, frozen, world):
        users, _ = world
        response = call(
            client_for("owner", users),
            "post",
            "/api/projects/private-vocab/resources",
            {"type": "skos:Concept", "data": {"prefLabel": {"de": "x"}}},
        )
        assert response.status_code == 409


@pytest.mark.parametrize("visibility", ["private", "public"])
@pytest.mark.parametrize("actor", ACTORS)
def test_create_matrix(seeded, actor, visibility):
    users, projects = seeded
    response = call(client_for(actor, users), "post", RELEASES.format(slug=projects[visibility].slug), {"version": "1"})
    assert response.status_code == expected_write(actor, visibility, 201, ("editor", "owner")), response.content


@pytest.mark.parametrize("visibility", ["private", "public"])
@pytest.mark.parametrize("actor", ACTORS)
@pytest.mark.parametrize("suffix", ["", "/1"])
def test_view_matrix(seeded, actor, visibility, suffix):
    users, projects = seeded
    ReleaseService().create(projects[visibility], "1")
    response = call(client_for(actor, users), "get", RELEASES.format(slug=projects[visibility].slug) + suffix)
    assert response.status_code == expected_view(actor, visibility), response.content


class TestApi:
    def test_list_and_download(self, seeded):
        users, projects = seeded
        editor = client_for("editor", users)
        created = call(editor, "post", RELEASES.format(slug="public-vocab"), {"version": "1.0"}).json()
        assert created["version"] == "1.0" and created["created_by"] == "editor"
        assert [r["version"] for r in editor.get(RELEASES.format(slug="public-vocab")).json()] == ["1.0"]
        response = download(client_for("anonymous", users), "public-vocab", "1.0")
        assert response["Content-Disposition"] == 'attachment; filename="public-vocab-1.0.json"'
        assert [r["local_id"] for r in response.json()["resources"]] == ["AAAAAA", "BBBBBB"]

    def test_unknown_or_invalid_version(self, seeded):
        users, _ = seeded
        owner = client_for("owner", users)
        assert download(owner, "private-vocab", "9").status_code == 404
        assert download(owner, "private-vocab", "-bad").status_code == 422
        assert call(owner, "post", RELEASES.format(slug="private-vocab"), {"version": "a b"}).status_code == 422

    def test_slug_and_project_are_fixed_after_release(self, seeded):
        users, projects = seeded
        ReleaseService().create(projects["private"], "1")
        owner = client_for("owner", users)
        assert (
            call(owner, "patch", "/api/projects/private-vocab", {"slug": "renamed"}).status_code == 422
        )  # fixed at creation (WP-189)
        assert call(owner, "delete", "/api/projects/private-vocab").status_code == 409

    def test_no_update_or_delete_endpoint(self, seeded):
        users, projects = seeded
        ReleaseService().create(projects["private"], "1")
        owner = client_for("owner", users)
        for method in ("put", "patch", "delete"):
            assert call(owner, method, RELEASES.format(slug="private-vocab") + "/1", {}).status_code == 405
        assert Release.objects.count() == 1


def test_seed_thesaurus_snapshot_is_fast(world):
    """Acceptance: the 1024-concept seed is released in under 2 s."""
    _, projects = world
    project = projects["public"]
    Project.objects.filter(pk=project.pk).update(origin="frozen")
    project.refresh_from_db()
    items = SkosMapper(Graph().parse("../fixtures/seeds/conservationthesaurus.ttl")).map().items
    ResourceService(project).bulk_create(items)
    start = time.perf_counter()
    release = ReleaseService().create_base(project)
    assert time.perf_counter() - start < 2
    assert len(release.snapshot["resources"]) == len(items) >= 1000
