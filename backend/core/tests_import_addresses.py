"""WP-219 (Q177, ADR-0020 footnote): own work continued at conserFAIRy addresses: notations, matches to the old URIs, refs remapped."""

import pytest
from django.conf import settings
from django.core.files.uploadedfile import SimpleUploadedFile
from rdflib import Graph, URIRef
from rdflib.namespace import OWL, SKOS

from core.models import Project, Release, Resource, ResourceLink
from core.services.errors import Invalid
from core.services.identifiers import STRICT, NotationGenerator
from core.services.importers.ontology import OntologyImportService
from core.services.importers.profile import ProfileImportService
from core.services.importers.vocabulary import VocabularyImportService
from core.testing import client_for

EX = "https://example.org/voc/"
ONTO = "https://example.org/onto/"
PREFIXES = """@prefix owl: <http://www.w3.org/2002/07/owl#> . @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix skos: <http://www.w3.org/2004/02/skos/core#> . @prefix dcterms: <http://purl.org/dc/terms/> .
@prefix xsd: <http://www.w3.org/2001/XMLSchema#> . @prefix foaf: <http://xmlns.com/foaf/0.1/> .
@prefix ex: <https://example.org/voc/> . @prefix on: <https://example.org/onto/> .
"""
LICENSE = "dcterms:license <https://creativecommons.org/licenses/by/4.0/>"
VOCABULARY = f"""<https://example.org/voc> a skos:ConceptScheme ; dcterms:title "V"@en ; owl:versionInfo "2" ; {LICENSE} ;
    owl:versionIRI <https://example.org/voc/2> .
ex:a a skos:Concept ; skos:prefLabel "A"@en .
ex:b a skos:Concept ; skos:prefLabel "B"@en ; skos:broader ex:a .
ex:c a skos:Concept ; skos:prefLabel "C"@en ; owl:deprecated true ; dcterms:isReplacedBy ex:b .
"""
ONTOLOGY = f"""<https://example.org/onto> a owl:Ontology ; dcterms:title "O"@en ; owl:versionInfo "1" ; {LICENSE} .
on:Thing a owl:Class ; rdfs:label "thing"@en ; rdfs:subClassOf foaf:Person .
on:Part a owl:Class ; rdfs:label "part"@en ; rdfs:subClassOf on:Thing .
on:has a owl:ObjectProperty ; rdfs:label "has"@en ; rdfs:domain on:Thing ; rdfs:range on:Part .
on:name a owl:DatatypeProperty ; rdfs:label "name"@en ; rdfs:domain on:Thing ; rdfs:range xsd:string .
foaf:Person a owl:Class ; rdfs:label "person"@en .
"""


def ttl(body: str) -> bytes:
    return (PREFIXES + body).encode()


def vocabulary(user, addresses="conserfairy", mode="continued", **kwargs):
    return VocabularyImportService(user).run(ttl(VOCABULARY), "v.ttl", "moved", mode, addresses=addresses, **kwargs)


def ontology(user, addresses="conserfairy", mode="continued", **kwargs):
    return OntologyImportService(user).run(
        ttl(ONTOLOGY), "o.ttl", "moved", mode, namespace=ONTO, addresses=addresses, **kwargs
    )


def by_old(project: Project, match: str) -> dict[str, Resource]:
    return {r.data[match][-1]["uri"]: r for r in project.resources.all() if match in r.data}


class TestVocabulary:
    def test_concepts_get_notations_and_keep_the_old_uri_as_a_match(self, world):
        project, report = vocabulary(world[0]["other"])
        assert (project.namespace, project.uri, project.origin) == (None, None, "continued")
        concepts = by_old(project, "exactMatch")
        assert set(concepts) == {EX + "a", EX + "b", EX + "c"}
        assert all(STRICT.fullmatch(r.local_id) for r in concepts.values())
        assert report["addresses"] == [{"old": EX + k, "notation": concepts[EX + k].local_id} for k in "abc"]

    def test_references_point_at_the_new_entries(self, world):
        project, _ = vocabulary(world[0]["other"])
        concepts = by_old(project, "exactMatch")
        a, b, c = (concepts[EX + k] for k in "abc")
        assert b.data["broader"] == {"ref": a.local_id}
        assert ResourceLink.objects.filter(source=b, target=a).exists()
        assert (c.status, c.replaced_by) == ("deprecated", {"ref": b.local_id})

    def test_the_base_release_names_only_conserfairy_addresses(self, world):
        users, _ = world
        project, _ = vocabulary(users["other"])
        release = Release.objects.get(project=project)
        assert (release.version, release.version_iri) == ("2", None)
        response = client_for("other", users).get("/api/projects/moved/releases/2/rdf")
        graph = Graph().parse(data=response.content, format="turtle")
        assert {str(s) for s in graph.subjects()} and all(
            str(s).startswith(settings.BASE_URI) for s in graph.subjects()
        )
        assert {str(o) for o in graph.objects(None, SKOS.exactMatch)} == {EX + "a", EX + "b", EX + "c"}

    def test_a_dry_run_returns_the_mapping_and_writes_nothing(self, world):
        project, report = vocabulary(world[0]["other"], dry_run=True)
        assert project is None and len(report["addresses"]) == 3
        assert not Project.objects.filter(slug="moved").exists() and not Resource.objects.exists()

    def test_the_file_addresses_stay_without_a_move(self, world):
        project, report = vocabulary(world[0]["other"], addresses="file")
        assert project.uri == "https://example.org/voc" and "addresses" not in report
        assert set(project.resources.values_list("local_id", flat=True)) == {EX + "a", EX + "b", EX + "c"}


class TestOntology:
    def test_own_elements_move_and_foreign_ones_keep_their_uri(self, world):
        project, report = ontology(world[0]["other"])
        classes = by_old(project, "equivalentClass")
        properties = by_old(project, "equivalentProperty")
        assert set(classes) == {ONTO + "Thing", ONTO + "Part"}
        assert set(properties) == {ONTO + "has", ONTO + "name"}
        person = project.resources.get(local_id="http://xmlns.com/foaf/0.1/Person")
        assert "equivalentClass" not in person.data
        assert [entry["old"] for entry in report["addresses"]] == [ONTO + n for n in ("Part", "Thing", "has", "name")]

    def test_references_follow_and_those_to_foreign_entries_stay(self, world):
        project, _ = ontology(world[0]["other"])
        classes = by_old(project, "equivalentClass")
        thing, part = classes[ONTO + "Thing"], classes[ONTO + "Part"]
        has = by_old(project, "equivalentProperty")[ONTO + "has"]
        assert part.data["subClassOf"] == [{"ref": thing.local_id}]
        assert thing.data["subClassOf"] == [{"ref": "http://xmlns.com/foaf/0.1/Person"}]
        assert (has.data["domain"], has.data["range"]) == ([{"ref": thing.local_id}], [{"ref": part.local_id}])
        assert ResourceLink.objects.filter(source=has, target=part).exists()

    def test_the_base_release_has_no_file_version_iri(self, world):
        users, _ = world
        project, _ = ontology(users["other"])
        response = client_for("other", users).get("/api/projects/moved/releases/1/rdf")
        graph = Graph().parse(data=response.content, format="turtle")
        assert project.uri is None and not set(graph.subjects(None, OWL.Ontology)) - {
            URIRef(f"{settings.BASE_URI}moved")
        }
        assert (None, OWL.equivalentClass, URIRef(ONTO + "Thing")) in graph


class TestChoice:
    @pytest.mark.parametrize("mode", ["frozen", "reused"])
    def test_refused_outside_continued(self, world, mode):
        with pytest.raises(Invalid) as error:
            ontology(world[0]["other"], mode=mode)
        assert (error.value.code, error.value.field) == ("import.addresses_mode", "addresses")

    def test_required_with_continued(self, world):
        with pytest.raises(Invalid) as error:
            vocabulary(world[0]["other"], addresses=None)
        assert error.value.code == "import.addresses_missing"

    def test_profiles_refuse_it(self, world):
        with pytest.raises(Invalid) as error:
            ProfileImportService(world[0]["other"]).run(b"", "p.ttl", "p", "continued", addresses="file")
        assert error.value.code == "import.addresses_mode"

    def test_batch_notations_are_distinct(self):
        notations = NotationGenerator().batch(500)
        assert len(set(notations)) == 500 and all(STRICT.fullmatch(n) for n in notations)


def upload(client, **fields):
    data = {"slug": "api-moved", "mode": "continued", **fields, "file": SimpleUploadedFile("v.ttl", ttl(VOCABULARY))}
    return client.post("/api/projects/import/vocabulary", data)


class TestApi:
    def test_anonymous_is_denied(self, world):
        assert upload(client_for("anonymous", world[0]), addresses="conserfairy").status_code == 401

    def test_logged_in_user_moves_the_addresses(self, world):
        response = upload(client_for("other", world[0]), addresses="conserfairy")
        assert response.status_code == 201 and len(response.json()["report"]["addresses"]) == 3

    def test_an_unknown_choice_or_a_frozen_mode_is_refused(self, world):
        client = client_for("other", world[0])
        assert upload(client, addresses="elsewhere").status_code == 422
        response = upload(client, mode="frozen", addresses="conserfairy")
        assert (response.status_code, response.json()["code"]) == (422, "import.addresses_mode")
