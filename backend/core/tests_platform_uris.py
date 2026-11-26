"""WP-096 (ADR-0025 B1, B3): a conserFAIRy URI is defined by one project only; reuse references a release of it."""

import pytest
from django.conf import settings
from django.core.files.uploadedfile import SimpleUploadedFile

from core.models import Membership, Project, Resource, ResourceLink
from core.services.errors import Invalid
from core.services.identifiers import UriBuilder
from core.services.importers.base import PLATFORM_KEPT
from core.services.importers.ontology import OntologyImportService
from core.services.importers.vocabulary import VocabularyImportService
from core.services.links import LinkBuilder
from core.services.projects import ProjectService
from core.services.releases import ReleaseService
from core.services.resources import ResourceService
from core.testing import client_for
from core.testing.profiles import platform_ontology

URL = "/api/projects/import/ontology"

PREFIXES = """@prefix owl: <http://www.w3.org/2002/07/owl#> . @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix skos: <http://www.w3.org/2004/02/skos/core#> . @prefix dcterms: <http://purl.org/dc/terms/> .
"""
LICENSE = "dcterms:license <https://creativecommons.org/licenses/by/4.0/>"


def base() -> str:
    return settings.BASE_URI


def ontology_file(ontology: str, *elements: str, imports: str = "") -> bytes:
    stated = f" ; owl:imports <{imports}>" if imports else ""
    body = "".join(f'<{e}> a owl:Class ; rdfs:label "c{i}"@en .\n' for i, e in enumerate(elements))
    return (
        PREFIXES
        + f'<{ontology}> a owl:Ontology ; dcterms:title "O"@en ; owl:versionInfo "1" ; {LICENSE}{stated} .\n'
        + body
    ).encode()


def vocabulary_file(scheme: str, *concepts: str) -> bytes:
    body = "".join(
        f'<{c}> a skos:Concept ; skos:inScheme <{scheme}> ; skos:prefLabel "c{i}"@en .\n'
        for i, c in enumerate(concepts)
    )
    return (PREFIXES + f'<{scheme}> a skos:ConceptScheme ; dcterms:title "S"@en ; {LICENSE} .\n' + body).encode()


class TestParse:
    @pytest.mark.parametrize("suffix", ["kur/ABC234", "kur/", "kur", "", "kur/version/1"])
    def test_inside(self, suffix):
        assert UriBuilder().is_platform_uri(base() + suffix)

    def test_parse_slug_and_local_id(self, db):  # parse looks up organisation segments (WP-102)
        assert UriBuilder().parse(base() + "kur/ABC234") == (None, "kur", "ABC234")
        for other in (
            "kur",
            "kur/",
            "kur/version/1",
            "kur/ABC234?x=1",
            "kur/ABC234#x",
            "https://example.org/kur/ABC234",
        ):
            assert UriBuilder().parse(other if other.startswith("https://example") else base() + other) is None

    @pytest.mark.parametrize(
        "look_alike",
        [
            "{scheme}://{HOST}{path}kur/X",
            "{scheme}://{host}.{path}kur/X",
            "{other}://{host}{path}kur/X",
            "{scheme}://{host}{PATH}kur/X",
            "{scheme}://{host}/x/..{path}kur/X",
            "{scheme}://{host}{path_encoded}kur/X",
        ],
    )
    def test_look_alikes_count_as_inside(self, look_alike, settings):
        settings.BASE_URI = "https://www.w3id.org/conserfairy/"
        uri = look_alike.format(
            scheme="https",
            other="http",
            host="www.w3id.org",
            HOST="WWW.W3ID.ORG",
            path="/conserfairy/",
            PATH="/conserFAIRy/",
            path_encoded="/conserfairy%2F",
        )
        assert UriBuilder().is_platform_uri(uri)

    @pytest.mark.parametrize(
        "outside",
        [
            "https://www.w3id.org/conserfairyx/kur/X",
            "https://www.w3id.org.evil.org/conserfairy/kur/X",
            "https://www.w3id.org:8443/conserfairy/kur/X",
            "https://evil.org/https://www.w3id.org/conserfairy/kur/X",
            "urn:x:conserfairy",
            "https://www.w3id.org/other/kur/X",
        ],
    )
    def test_outside(self, outside, settings):
        settings.BASE_URI = "https://www.w3id.org/conserfairy/"
        assert not UriBuilder().is_platform_uri(outside)

    def test_default_port_is_the_same_host(self, settings):
        settings.BASE_URI = "https://www.w3id.org/conserfairy/"
        assert UriBuilder().is_platform_uri("https://www.w3id.org:443/conserfairy/kur/X")


class TestKeptUrisAreRefused:
    @pytest.mark.parametrize("mode", ["frozen", "continued"])
    def test_vocabulary_export_of_a_platform_project(self, world, mode):
        users, _ = world
        content = vocabulary_file(base() + "thes", base() + "thes/ABC234")
        with pytest.raises(Invalid) as error:
            VocabularyImportService(users["owner"]).run(
                content,
                "v.ttl",
                "copy",
                mode,
                namespace="https://own.org/v/",
                addresses="file" if mode == "continued" else None,
            )
        assert error.value.message == PLATFORM_KEPT
        assert base() + "thes" in error.value.errors and not Project.objects.filter(slug="copy").exists()

    @pytest.mark.parametrize("mode", ["frozen", "continued"])
    def test_ontology_export_or_platform_element_in_a_foreign_file(self, world, mode):
        users, _ = world
        content = ontology_file("https://example.org/onto", "https://example.org/onto/A", base() + "kur/ABC234")
        with pytest.raises(Invalid) as error:
            OntologyImportService(users["owner"]).run(
                content,
                "o.ttl",
                "copy",
                mode,
                namespace="https://example.org/onto/",
                addresses="file" if mode == "continued" else None,
            )
        assert error.value.errors == [base() + "kur/ABC234"]

    def test_a_platform_version_iri_is_refused(self, world):
        users, _ = world
        content = ontology_file("https://example.org/onto", "https://example.org/onto/A").replace(
            b'owl:versionInfo "1"', f'owl:versionInfo "1" ; owl:versionIRI <{base()}kur/version/1>'.encode()
        )
        with pytest.raises(Invalid) as error:
            OntologyImportService(users["owner"]).run(content, "o.ttl", "copy", "frozen")
        assert error.value.errors == [base() + "kur/version/1"]

    def test_api_refusal_names_no_project(self, world):
        users, _ = world
        platform_ontology(users["owner"], visibility="private")
        content = ontology_file(base() + "kur", base() + "kur/ABC234")

        def post(actor: str):
            return client_for(actor, users).post(
                URL, {"file": SimpleUploadedFile("o.ttl", content), "slug": "copy", "mode": "frozen"}
            )

        assert post("anonymous").status_code == 401
        refused = post("other")
        assert refused.status_code == 422 and refused.json()["detail"] == PLATFORM_KEPT
        assert (
            post("owner").json() == refused.json()
        )  # the same for the defining project's owner: nothing about it is told


class TestReusedOntology:
    def test_reuse_of_a_released_platform_ontology_references_its_release(self, world):
        users, _ = world
        kur, classes = platform_ontology(users["owner"])
        project, report = OntologyImportService(users["other"]).run(
            ontology_file(base() + "kur", *classes), "o.ttl", "mine", "reused"
        )
        assert list(project.imports.all()) == [kur.releases.get()]
        kept = Resource.objects.get(project=project, local_id=classes[0])
        with pytest.raises(Exception):
            ResourceService(project, users["other"]).update(
                kept.local_id, {"label": {"en": "changed"}}
            )  # read-only (ADR-0020)

    @pytest.mark.parametrize("case", ["private", "missing", "unreleased", "not_in_release"])
    def test_refused_the_same_way_without_a_readable_release(self, world, case):
        users, _ = world
        _, classes = platform_ontology(
            users["owner"], visibility="private" if case == "private" else "public", release=case != "unreleased"
        )
        uri = {"missing": base() + "nobody/ABC234"}.get(case, classes[0])
        if case == "not_in_release":
            kur = Project.objects.get(slug="kur")
            uri = UriBuilder().resource_uri(
                ResourceService(kur, users["owner"]).create("owl:Class", None, {"label": {"en": "C"}})
            )
        with pytest.raises(Invalid) as error:
            OntologyImportService(users["other"]).run(
                ontology_file("https://example.org/onto", uri), "o.ttl", "mine", "reused"
            )
        assert error.value.errors == [uri] and "kur" not in error.value.message

    def test_owl_imports_version_is_the_release_used(self, world):
        users, _ = world
        kur, classes = platform_ontology(users["owner"])
        ReleaseService(users["owner"]).create(kur, "2")
        content = ontology_file("https://example.org/onto", classes[0], imports=base() + "kur/version/1")
        project, _ = OntologyImportService(users["other"]).run(content, "o.ttl", "mine", "reused")
        assert list(project.imports.all()) == [kur.releases.get(version="1")]


class TestLinks:
    def test_a_platform_uri_resolves_to_the_defining_project(self, world):
        users, _ = world
        kur, classes = platform_ontology(users["owner"])
        mine, _ = OntologyImportService(users["other"]).run(
            ontology_file(base() + "kur", *classes), "o.ttl", "mine", "reused"
        )
        other = ProjectService(users["other"]).create({"slug": "third", "kind": "ontology", "title": {"en": "t"}})
        child = ResourceService(other, users["other"]).create(
            "owl:Class", None, {"label": {"en": "C"}, "subClassOf": [{"uri": classes[0]}]}
        )
        target = ResourceLink.objects.get(source=child).target
        assert target.project == kur and target.local_id == classes[0].rsplit("/", 1)[1]
        assert LinkBuilder(mine, lambda lid: None, users["other"]).resolve_uri(classes[1]).project == kur

    def test_an_unreadable_defining_project_is_not_a_target(self, world):
        users, _ = world
        _, classes = platform_ontology(users["owner"], visibility="private")
        other = ProjectService(users["other"]).create({"slug": "third", "kind": "ontology", "title": {"en": "t"}})
        assert LinkBuilder(other, lambda lid: None, users["other"]).resolve_uri(classes[0]) is None
        Membership.objects.create(project=Project.objects.get(slug="kur"), user=users["other"], role="viewer")
        assert LinkBuilder(other, lambda lid: None, users["other"]).resolve_uri(classes[0]).project.slug == "kur"
