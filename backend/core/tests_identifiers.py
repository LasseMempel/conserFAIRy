"""WP-012: notation generator, URI builder, generated local ids in the API, immutable local ids."""

import random

import pytest
from django.test import override_settings

from core.models import Project, Resource
from core.services.errors import Conflict, Invalid
from core.services.identifiers import ALPHABET, NotationGenerator, UriBuilder
from core.services.resources import ResourceService
from core.testing import call, client_for

STRICT = set(ALPHABET)


@pytest.fixture
def project(db):
    return Project.objects.create(slug="voc", kind="vocabulary", title={"en": "voc"})


class FixedRandom(random.Random):
    """Yields the characters of `sequence` in order (to force collisions)."""

    def __init__(self, sequence: str):
        super().__init__()
        self.chars = iter(sequence)

    def choice(self, seq):
        return next(self.chars)


class TestNotationGenerator:
    def test_10000_generated_notations_are_unique_and_well_formed(self, project):
        generator = NotationGenerator(random.Random(42))
        seen: set[str] = set()
        for _ in range(10_000):
            notation = generator.generate(project, reserved=seen)
            assert len(notation) == 6 and set(notation) <= STRICT
            seen.add(notation)
        assert len(seen) == 10_000

    def test_collision_retries(self, project):
        Resource.objects.create(project=project, type="t", local_id="AAAAAA")
        assert NotationGenerator(FixedRandom("AAAAAA" + "BBBBBB")).generate(project) == "BBBBBB"

    def test_gives_up_after_fixed_attempts(self, project):
        Resource.objects.create(project=project, type="t", local_id="AAAAAA")
        with pytest.raises(Conflict, match="free notation"):
            NotationGenerator(FixedRandom("A" * 6 * NotationGenerator.MAX_ATTEMPTS)).generate(project)

    @pytest.mark.parametrize(
        "value,legacy,ok",
        [
            ("ABC234", False, True),
            ("abc234", False, False),
            ("ABC23", False, False),
            ("ABCD10", False, False),
            ("A14228", False, False),
            ("A14228", True, True),
            ("my-id_1.2~", True, True),
            ("has space", True, False),
            ("https://x.org/a", True, False),
            ("ABC234\n", False, False),
            ("my-id\n", True, False),
        ],
    )
    def test_validate(self, value, legacy, ok):
        if ok:
            assert NotationGenerator.validate(value, allow_legacy=legacy) == value
        else:
            with pytest.raises(Invalid):
                NotationGenerator.validate(value, allow_legacy=legacy)


class TestUriBuilder:
    def test_native_uri_follows_base_uri_without_db_change(self, project):
        resource = ResourceService(project).create("skos:Concept", "ABC234", {"prefLabel": {"de": "x"}})
        with override_settings(BASE_URI="https://a.org/id/"):
            assert UriBuilder().resource_uri(resource) == "https://a.org/id/voc/ABC234"
        with override_settings(BASE_URI="https://b.org/"):
            assert UriBuilder().resource_uri(resource) == "https://b.org/voc/ABC234"
        assert Resource.objects.get(pk=resource.pk).local_id == "ABC234"

    def test_kept_uris_and_minted_ids_in_one_project(self, db):
        """A continued vocabulary: imported concepts keep their URI, new ones use the stored namespace (ADR-0020)."""
        own = Project.objects.create(
            slug="own", kind="vocabulary", origin="continued", title={"en": "o"}, namespace="https://x.org/c/"
        )
        service = ResourceService(own)
        service.bulk_create([("skos:Concept", "https://x.org/c/1", {"prefLabel": {"de": "x"}})])
        minted = service.create("skos:Concept", None, {"prefLabel": {"de": "y"}})
        kept = Resource.objects.get(project=own, local_id="https://x.org/c/1")
        uris = UriBuilder("https://other.org/")
        assert uris.resource_uri(kept) == "https://x.org/c/1"
        assert uris.resource_uri(minted) == "https://x.org/c/" + minted.local_id

    def test_base_uri_change_affects_only_derived_namespaces(self, project):
        stored = Project.objects.create(slug="ns", kind="vocabulary", title={"en": "n"}, namespace="https://own.org/v#")
        assert UriBuilder("https://a.org/").project_namespace(stored) == "https://own.org/v#"
        assert UriBuilder("https://a.org/").project_namespace(project) == "https://a.org/voc/"
        assert UriBuilder("https://b.org/").project_namespace(project) == "https://b.org/voc/"

    @pytest.mark.parametrize(
        "namespace,uri,expected",
        [
            (None, None, "https://a.org/voc"),
            ("https://own.org/v#", None, "https://own.org/v"),
            ("https://own.org/v/", "https://own.org/scheme", "https://own.org/scheme"),
        ],
    )
    def test_project_uri(self, project, namespace, uri, expected):
        project.namespace, project.uri = namespace, uri
        assert UriBuilder("https://a.org/").project_uri(project) == expected


class TestServiceRules:
    def test_missing_local_id_is_generated_and_notation_not_stored(self, project):
        resource = ResourceService(project).create("skos:Concept", None, {"prefLabel": {"de": "x"}})
        assert len(resource.local_id) == 6 and set(resource.local_id) <= STRICT
        assert "notation" not in resource.data

    def test_notation_in_data_becomes_local_id(self, project):
        assert (
            ResourceService(project)
            .create("skos:Concept", None, {"prefLabel": {"de": "x"}, "notation": "XYZ234"})
            .local_id
            == "XYZ234"
        )

    def test_invalid_or_duplicate_proposed_notation(self, project):
        service = ResourceService(project)
        with pytest.raises(Invalid):
            service.create("skos:Concept", "bad", {"prefLabel": {"de": "x"}})
        service.create("skos:Concept", "ABC234", {"prefLabel": {"de": "x"}})
        with pytest.raises(Conflict):
            service.create("skos:Concept", "ABC234", {"prefLabel": {"de": "y"}})

    @pytest.mark.parametrize("origin", ["new", "continued", "reused"])
    def test_api_create_mints_a_notation_in_every_editable_mode(self, db, origin):
        project = Project.objects.create(slug=f"m-{origin}", kind="vocabulary", origin=origin, title={"en": "m"})
        assert set(ResourceService(project).create("skos:Concept", None, {"prefLabel": {"de": "x"}}).local_id) <= STRICT
        with pytest.raises(Invalid):
            ResourceService(project).create("skos:Concept", "https://x.org/c/2", {"prefLabel": {"de": "x"}})


class TestApi:
    def test_create_without_local_id_returns_generated_id_and_uri(self, world):
        users, _ = world
        with override_settings(BASE_URI="https://w3id.example/cf/"):
            response = call(
                client_for("owner", users),
                "post",
                "/api/projects/private-vocab/resources",
                {"type": "skos:Concept", "data": {"prefLabel": {"de": "Neu"}}},
            )
        assert response.status_code == 201, response.content
        body = response.json()
        assert body["uri"] == f"https://w3id.example/cf/private-vocab/{body['local_id']}"

    def test_changing_local_id_returns_409(self, world):
        users, projects = world
        base = (
            ResourceService(projects["private"])
            .create("skos:Concept", "ABC234", {"prefLabel": {"de": "x"}})
            .updated_at.isoformat()
        )
        owner = client_for("owner", users)
        url = "/api/projects/private-vocab/resources/item?local_id=ABC234"
        assert (
            call(
                owner, "put", url, {"local_id": "XYZ234", "data": {"prefLabel": {"de": "x"}}, "updated_at": base}
            ).status_code
            == 409
        )
        assert (
            call(
                owner, "put", url, {"data": {"prefLabel": {"de": "x"}, "notation": "XYZ234"}, "updated_at": base}
            ).status_code
            == 409
        )
        assert (
            call(
                owner, "put", url, {"local_id": "ABC234", "data": {"prefLabel": {"de": "y"}}, "updated_at": base}
            ).status_code
            == 200
        )
