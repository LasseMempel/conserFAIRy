"""WP-095 (ADR-0025 B2, B3): version IRIs of releases; an ontology builds on one release per imported project."""

import pytest
from django.conf import settings

from core.models import Membership, Project
from core.services.errors import Invalid
from core.services.identifiers import UriBuilder
from core.services.importers.ontology import OntologyImportService
from core.services.importers.vocabulary import VocabularyImportService
from core.services.projects import ProjectService
from core.services.releases import ReleaseService
from core.testing import client_for

PREFIXES = """@prefix owl: <http://www.w3.org/2002/07/owl#> . @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix skos: <http://www.w3.org/2004/02/skos/core#> . @prefix dcterms: <http://purl.org/dc/terms/> .
@prefix ex: <https://example.org/onto/> .
"""
LICENSE = "dcterms:license <https://creativecommons.org/licenses/by/4.0/>"
VERSION_IRI = "https://example.org/onto/2.0"


def ontology(extra: str = "", version_iri: str | None = VERSION_IRI) -> bytes:
    stated = f" ; owl:versionIRI <{version_iri}>" if version_iri else ""
    return (
        PREFIXES
        + f"""<https://example.org/onto> a owl:Ontology ; dcterms:title "O"@en ; owl:versionInfo "2.0" ; {LICENSE}
        {stated} {extra} .
        ex:Thing a owl:Class ; rdfs:label "thing"@en ."""
    ).encode()


def importing(*iris: str) -> bytes:
    return ontology(" ; " + " ; ".join(f"owl:imports <{iri}>" for iri in iris), version_iri=None)


def platform_ontology(user, slug: str = "kur", versions=("0.1", "0.2"), visibility: str = "public") -> Project:
    project = ProjectService(user).create(
        {"slug": slug, "kind": "ontology", "title": {"en": slug}, "visibility": visibility}
    )
    for version in versions:
        ReleaseService(user).create(project, version)
    return project


@pytest.fixture(autouse=True)
def _offline(no_network):
    """owl:imports and owl:versionIRI are never fetched."""


class TestVersionUri:
    def test_platform_release_is_computed(self, world):
        users, _ = world
        project = platform_ontology(users["owner"], versions=("0.1",))
        release = project.releases.get()
        assert UriBuilder().version_uri(release) == f"{settings.BASE_URI}kur/version/0.1"
        assert release.version_iri is None  # computed, never stored (ADR-0002)

    def test_foreign_release_keeps_the_file_value_or_has_none(self, world):
        users, _ = world
        kept, _ = OntologyImportService(users["owner"]).run(ontology(), "o.ttl", "kept", "frozen")
        assert UriBuilder().version_uri(kept.releases.get()) == VERSION_IRI
        bare, _ = OntologyImportService(users["owner"]).run(ontology(version_iri=None), "o.ttl", "bare", "frozen")
        assert UriBuilder().version_uri(bare.releases.get()) is None

    def test_own_namespace_has_no_version_iri(self, world):
        users, _ = world
        project = ProjectService(users["owner"]).create(
            {"slug": "own", "kind": "ontology", "title": {"en": "o"}, "namespace": "https://own.org/o/"}
        )
        assert UriBuilder().version_uri(ReleaseService(users["owner"]).create(project, "1")) is None


class TestImporters:
    def test_skos_import_keeps_the_version_iri(self, world):
        users, _ = world
        body = (
            PREFIXES
            + f"""ex:scheme a skos:ConceptScheme ; dcterms:title "S"@en ; {LICENSE} ; owl:versionIRI <{VERSION_IRI}> .
            ex:c a skos:Concept ; skos:inScheme ex:scheme ; skos:prefLabel "c"@en ."""
        ).encode()
        project, report = VocabularyImportService(users["owner"]).run(body, "v.ttl", "voc", "frozen")
        assert project.releases.get().version_iri == VERSION_IRI and report["version_iri"] == VERSION_IRI

    def test_a_literal_version_iri_is_rejected_for_a_base_release(self, world):
        users, _ = world
        body = ontology(' ; owl:versionIRI "2.0"', version_iri=None)
        with pytest.raises(Invalid) as error:
            OntologyImportService(users["owner"]).run(body, "o.ttl", "o", "frozen")
        assert any("owl:versionIRI" in e for e in error.value.errors)
        project, report = OntologyImportService(users["owner"]).run(body, "o.ttl", "o", "reused")  # no base release
        assert report["version_iri"] is None and not project.releases.exists()


class TestImports:
    def test_version_iri_names_that_release(self, world):
        users, _ = world
        kur = platform_ontology(users["owner"])
        project, report = OntologyImportService(users["other"]).run(
            importing(f"{settings.BASE_URI}kur/version/0.1"), "o.ttl", "child", "frozen"
        )
        assert list(project.imports.all()) == [kur.releases.get(version="0.1")]
        assert report["imports"][0] | {} == {
            "iri": f"{settings.BASE_URI}kur/version/0.1",
            "status": "resolved",
            "project": "kur",
            "version": "0.1",
        }

    def test_project_uri_names_the_latest_release(self, world):
        users, _ = world
        kur = platform_ontology(users["owner"])
        project, _ = OntologyImportService(users["other"]).run(
            importing(f"{settings.BASE_URI}kur"), "o.ttl", "child", "frozen"
        )
        assert list(project.imports.all()) == [kur.releases.get(version="0.2")]

    def test_one_release_per_imported_project(self, world):
        users, _ = world
        kur = platform_ontology(users["owner"])
        project, report = OntologyImportService(users["other"]).run(
            importing(f"{settings.BASE_URI}kur/version/0.1", f"{settings.BASE_URI}kur"), "o.ttl", "child", "frozen"
        )
        assert list(project.imports.all()) == [kur.releases.get(version="0.1")]
        assert {entry["status"] for entry in report["imports"]} == {"resolved"}

    def test_unreadable_or_unreleased_projects_are_not_resolved(self, world):
        users, _ = world
        platform_ontology(users["owner"], visibility="private")
        platform_ontology(users["owner"], slug="draft", versions=())
        project, report = OntologyImportService(users["other"]).run(
            importing(f"{settings.BASE_URI}kur/version/0.1", f"{settings.BASE_URI}draft"), "o.ttl", "child", "frozen"
        )
        assert not project.imports.exists()
        assert [entry["status"] for entry in report["imports"]] == ["unresolved", "unresolved"]
        assert "project" not in report["imports"][0]  # no existence leak


class TestApi:
    def test_releases_show_their_version_iri(self, world):
        users, _ = world
        platform_ontology(users["owner"], versions=("0.1",))
        body = client_for("anonymous", users).get("/api/projects/kur/releases").json()
        assert body[0]["version_iri"] == f"{settings.BASE_URI}kur/version/0.1"

    def test_detail_shows_the_latest_version_iri_and_readable_imports(self, world):
        users, _ = world
        kur = platform_ontology(users["owner"], visibility="private")
        Membership.objects.create(project=kur, user=users["other"], role="viewer")
        child, _ = OntologyImportService(users["other"]).run(
            importing(f"{settings.BASE_URI}kur"), "o.ttl", "child", "frozen", visibility="public"
        )
        own = client_for("other", users).get("/api/projects/child").json()
        assert own["version_iri"] is None  # a frozen foreign file without owl:versionIRI
        assert own["imports"] == [
            {
                "project": "kur",
                "version": "0.2",
                "title": {"en": "kur"},
                "version_iri": f"{settings.BASE_URI}kur/version/0.2",
            }
        ]
        assert (
            client_for("anonymous", users).get("/api/projects/child").json()["imports"] == []
        )  # private kur stays hidden
        assert (
            client_for("owner", users).get("/api/projects/kur").json()["version_iri"]
            == f"{settings.BASE_URI}kur/version/0.2"
        )
