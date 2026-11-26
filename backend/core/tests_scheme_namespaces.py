"""WP-224 (Q182): namespaces of any scheme. A `tag:` ontology or `urn:` vocabulary continued in its own namespace keeps every
address; its entries are own; new entries get addresses under that namespace; the project keeps the file's address."""

import pytest
from pydantic import TypeAdapter, ValidationError
from rdflib import RDF, Graph, URIRef
from rdflib.namespace import OWL, SKOS
from rdflib.compare import isomorphic

from core.models import Project, Resource
from core.schemas.projects import Namespace, ProjectCreate
from core.services.errors import Invalid
from core.services.exporters.ontology import OntologyExport
from core.services.exporters.resources import ProjectContent
from core.services.exporters.vocabulary import VocabularyExport
from core.services.identifiers import STRICT, UriBuilder
from core.services.importers.ontology import OntologyImportService
from core.services.importers.vocabulary import VocabularyImportService
from core.services.projects import ProjectService
from core.services.releases import ReleaseService
from core.services.resources import ResourceService
from core.services.uri_overlaps import UriOverlapService

TAG = "tag:example.org,2026:"
URN = "urn:example:voc:"
PREFIXES = """@prefix owl: <http://www.w3.org/2002/07/owl#> . @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix skos: <http://www.w3.org/2004/02/skos/core#> . @prefix dcterms: <http://purl.org/dc/terms/> .
"""
LICENSE = "dcterms:license <https://creativecommons.org/licenses/by/4.0/>"
ONTOLOGY = f"""<{TAG}onto> a owl:Ontology ; dcterms:title "T"@en ; owl:versionInfo "1" ; {LICENSE} .
<{TAG}Painting> a owl:Class ; rdfs:label "Painting"@en .
<{TAG}Frame> a owl:Class ; rdfs:label "Frame"@en ; rdfs:subClassOf <{TAG}Painting> .
<{TAG}hasFrame> a owl:ObjectProperty ; rdfs:label "has frame"@en ; rdfs:domain <{TAG}Painting> ; rdfs:range <{TAG}Frame> .
"""
VOCABULARY = f"""<{URN}scheme> a skos:ConceptScheme ; dcterms:title "V"@en ; owl:versionInfo "1" ; {LICENSE} .
<{URN}a> a skos:Concept ; skos:prefLabel "A"@en .
<{URN}b> a skos:Concept ; skos:prefLabel "B"@en ; skos:broader <{URN}a> .
"""


@pytest.fixture(autouse=True)
def _offline(no_network):
    pass


def ontology(user, slug="tagged", **kwargs):
    return OntologyImportService(user).run(
        (PREFIXES + ONTOLOGY).encode(), "t.ttl", slug, "continued", namespace=TAG, addresses="file", **kwargs
    )


def vocabulary(user, slug="urned", **kwargs):
    return VocabularyImportService(user).run(
        (PREFIXES + VOCABULARY).encode(), "v.ttl", slug, "continued", namespace=URN, addresses="file", **kwargs
    )


class TestNamespaceRule:
    @pytest.mark.parametrize("value", [TAG, URN, "urn:example:voc/", "tag:example.org,2026:voc#", "https://x.org/v/"])
    def test_accepted(self, value):
        assert TypeAdapter(Namespace).validate_python(value) == value

    @pytest.mark.parametrize(
        "value,code",
        [
            ("https://x.org/v:", "project.namespace_end"),
            ("urn:example:voc", "project.namespace_end"),
            ("javascript:alert(1)//", "text.address"),
            ("data:text/html,x/", "text.address"),
            ("tag:", "text.address"),
            ("tag:a b:", "text.address"),
            ('urn:x"y:', "text.address"),
            ("http:/x/", "text.http_uri"),
        ],
    )
    def test_refused(self, value, code):
        with pytest.raises(ValidationError) as exc:
            TypeAdapter(Namespace).validate_python(value)
        assert exc.value.errors()[0]["type"] == code


class TestProjectAddress:
    def body(self, **kwargs):
        return ProjectCreate(slug="tagp", kind="vocabulary", title={"en": "T"}, **kwargs).dict(exclude_unset=True)

    def test_a_namespace_ending_with_a_colon_needs_a_typed_address(self, world):
        with pytest.raises(Invalid) as exc:
            ProjectService(world[0]["owner"]).create(self.body(namespace=TAG))
        assert (exc.value.code, exc.value.field) == ("project.uri_required", "uri")
        project = ProjectService(world[0]["owner"]).create(self.body(namespace=TAG, uri=TAG + "voc"))
        assert UriBuilder().project_uri(project) == TAG + "voc"

    def test_other_ends_still_derive_it(self, world):
        project = ProjectService(world[0]["owner"]).create(self.body(namespace="urn:example:voc/"))
        assert UriBuilder().project_uri(project) == "urn:example:voc"

    def test_an_update_cannot_drop_the_address(self, world):
        service = ProjectService(world[0]["owner"])
        service.create(self.body(namespace=TAG, uri=TAG + "voc"))
        with pytest.raises(Invalid) as exc:
            service.update("tagp", {"uri": ""})
        assert exc.value.code == "project.uri_required"
        with pytest.raises(Invalid):
            service.update("tagp", {"namespace": URN, "uri": None})
        assert Project.objects.get(slug="tagp").uri == TAG + "voc"

    def test_the_import_keeps_the_files_address(self, world):
        project, _ = ontology(world[0]["owner"])
        assert (project.namespace, project.uri) == (TAG, TAG + "onto")


class TestContinuedTagOntology:
    def test_elements_are_own_and_editable_and_new_ones_mint_under_the_namespace(self, world):
        owner = world[0]["owner"]
        project, _ = ontology(owner)
        uris = UriBuilder()
        assert all(uris.owns(project, r.local_id) for r in project.resources.all())
        ResourceService(project, owner).update(TAG + "Painting", {"label": {"en": "Painting!"}})
        new = ResourceService(project, owner).create("owl:Class", None, {"label": {"en": "Canvas"}})
        assert STRICT.fullmatch(new.local_id) and uris.resource_uri(new) == TAG + new.local_id
        release = ReleaseService(owner).create(project, "2")
        assert set(ReleaseService.resources_by_uri(release)) == {
            TAG + "Painting",
            TAG + "Frame",
            TAG + "hasFrame",
            TAG + new.local_id,
        }
        g = Graph().parse(data=OntologyExport(ProjectContent.of_release(release)).body("ttl"), format="turtle")
        assert {URIRef(TAG + "Painting"), URIRef(TAG + new.local_id)} <= set(g.subjects(RDF.type, OWL.Class))
        assert (URIRef(TAG + "onto"), RDF.type, OWL.Ontology) in g

    @pytest.mark.parametrize("fmt,parser", [("ttl", "turtle"), ("xml", "xml")])
    def test_turtle_and_rdf_xml_parse_back_to_the_same_graph(self, world, fmt, parser):
        owner = world[0]["owner"]
        project, _ = ontology(owner)
        ResourceService(project, owner).create("owl:ObjectProperty", None, {"label": {"en": "depicts"}})
        export = OntologyExport(ProjectContent.live(project))
        turtle = Graph().parse(data=export.body("ttl"), format="turtle")
        assert isomorphic(Graph().parse(data=export.body(fmt), format=parser), turtle)
        assert any(str(p).startswith(TAG) for p in turtle.subjects(RDF.type, OWL.ObjectProperty))

    def test_the_overlap_check_finds_the_same_namespace(self, world):
        users, _ = world
        ontology(users["owner"])
        overlaps = UriOverlapService(users["owner"]).overlaps(namespace=TAG)
        assert [(o["project"], o["namespace"]) for o in overlaps] == [("tagged", True)]
        assert UriOverlapService(users["owner"]).overlaps(namespace="tag:example.org,2027:") == []


class TestContinuedUrnVocabulary:
    def test_concepts_are_own_and_a_new_one_mints_under_the_namespace(self, world):
        owner = world[0]["owner"]
        project, _ = vocabulary(owner)
        assert (project.namespace, project.uri) == (URN, URN + "scheme")
        uris = UriBuilder()
        assert set(project.resources.values_list("local_id", flat=True)) == {URN + "a", URN + "b"}
        assert all(uris.owns(project, r.local_id) for r in project.resources.all())
        ResourceService(project, owner).update(URN + "a", {"prefLabel": {"en": "A!"}})
        new = ResourceService(project, owner).create("skos:Concept", None, {"prefLabel": {"en": "C"}})
        assert uris.resource_uri(new) == URN + new.local_id
        release = ReleaseService(owner).create(project, "2")
        g = Graph().parse(data=VocabularyExport(ProjectContent.of_release(release)).body("ttl"), format="turtle")
        assert {URIRef(URN + "a"), URIRef(URN + "b"), URIRef(URN + new.local_id)} == set(
            g.subjects(RDF.type, SKOS.Concept)
        )
        assert (URIRef(URN + "b"), SKOS.broader, URIRef(URN + "a")) in g

    def test_without_a_typed_namespace_the_hint_asks_for_one(self, world):
        with pytest.raises(Invalid) as exc:
            VocabularyImportService(world[0]["owner"]).run(
                (PREFIXES + VOCABULARY).encode(), "v.ttl", "urned", "continued", addresses="file"
            )
        assert exc.value.code == "import.namespace_missing"
        assert [i.code for i in exc.value.items] == ["import.namespace_hint"]
        assert not Resource.objects.filter(project__slug="urned").exists()
