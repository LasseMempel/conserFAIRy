"""WP-098: a newer edition of a frozen vocabulary or ontology becomes a new release (diff, deprecation, refusals, permissions, seed)."""
import time
from pathlib import Path

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from rdflib import OWL, RDF, SKOS, Graph, Literal, URIRef

from core.models import Membership, Project, Resource
from core.services.errors import Conflict, Invalid
from core.services.importers.edition import EditionImportService
from core.services.importers.ontology import OntologyImportService
from core.services.importers.vocabulary import VocabularyImportService
from core.services.releases import ReleaseService
from core.testing import client_for

SCHEME = "https://example.org/voc"
C = "https://example.org/voc/"
SEED = Path(__file__).resolve().parents[2] / "fixtures" / "seeds" / "conservationthesaurus.ttl"
KUR = SEED.with_name("kur-ontologie.ttl")
THESAURUS = "https://www.w3id.org/archlink/terms/conservationthesaurus"


def vocabulary(version: str | None, concepts: dict[str, str], deprecated: tuple[str, ...] = (), scheme: str = SCHEME) -> bytes:
    stated = f' ; owl:versionInfo "{version}"' if version else ""
    body = "".join(f'<{C}{key}> a skos:Concept ; skos:inScheme <{scheme}> ; skos:prefLabel "{label}"@en'
                   + (" ; owl:deprecated true" if key in deprecated else "") + " .\n" for key, label in concepts.items())
    return ("@prefix skos: <http://www.w3.org/2004/02/skos/core#> . @prefix dcterms: <http://purl.org/dc/terms/> .\n"
            "@prefix owl: <http://www.w3.org/2002/07/owl#> .\n"
            f'<{scheme}> a skos:ConceptScheme ; dcterms:title "Voc"@en ; '
            f"dcterms:license <https://creativecommons.org/licenses/by/4.0/>{stated} .\n" + body).encode()


@pytest.fixture(autouse=True)
def _offline(no_network):
    """Parsers never fetch (ADR-0018)."""


@pytest.fixture
def voc(world):
    """A frozen vocabulary `voc` (version 1: a, b, c) with every role."""
    users, _ = world
    project, _ = VocabularyImportService(users["owner"]).run(vocabulary("1", {"a": "A", "b": "B", "c": "C"}), "v.ttl", "voc", "frozen")
    for role in ("viewer", "contributor", "editor"):
        Membership.objects.create(project=project, user=users[role], role=role)
    return users, project


def edition(setup, content: bytes, version=None, dry_run=False) -> dict:
    users, project = setup
    return EditionImportService(users["owner"]).run(project, content, "v.ttl", version, dry_run)


def status(local: str) -> str:
    return Resource.objects.get(project__slug="voc", local_id=C + local).status


class TestDiff:
    def test_added_changed_removed_unchanged(self, voc):
        report = edition(voc, vocabulary("2", {"a": "A", "b": "B new", "d": "D"}))["edition"]
        assert (report["added"]["total"], report["changed"]["total"], report["removed"]["total"], report["unchanged"]) == (1, 1, 1, 1)
        assert report["added"]["samples"] == [{"id": C + "d", "label": {"en": "D"}}]
        assert report["removed"]["samples"][0]["id"] == C + "c"
        assert status("c") == "deprecated" and Resource.objects.get(local_id=C + "c").replaced_by is None
        release = ReleaseService.get(voc[1], "2")
        assert {r["local_id"]: r["status"] for r in release.snapshot["resources"]}[C + "c"] == "deprecated"
        assert ReleaseService.get(voc[1], "1").snapshot["resources"][2]["status"] == "active"  # older release unchanged

    def test_dry_run_changes_nothing(self, voc):
        report = edition(voc, vocabulary("2", {"a": "A"}), dry_run=True)
        assert report["edition"]["removed"]["total"] == 2
        assert status("b") == "active" and not ReleaseService.list(voc[1]).filter(version="2").exists()

    def test_removed_entry_that_returns_is_active_again(self, voc):
        edition(voc, vocabulary("2", {"a": "A", "b": "B"}))
        report = edition(voc, vocabulary("3", {"a": "A", "b": "B", "c": "C"}))["edition"]
        assert report["reactivated"]["total"] == 1 and status("c") == "active"

    def test_an_edition_bumps_the_revision(self, voc):
        """The tree ETag is built from `Project.revision` (ADR-0015); a stale one would hide the edition from cached clients."""
        before = Project.objects.get(slug="voc").revision
        edition(voc, vocabulary("2", {"a": "A"}), dry_run=True)
        assert Project.objects.get(slug="voc").revision == before
        edition(voc, vocabulary("2", {"a": "A"}))
        assert Project.objects.get(slug="voc").revision > before

    def test_metadata_and_provenance_follow_the_edition(self, voc):
        content = vocabulary("2", {"a": "A"}).replace(b'"Voc"@en', b'"Voc 2"@en')
        edition(voc, content)
        project = Project.objects.get(slug="voc")
        assert project.title == {"en": "Voc 2"} and len(project.provenance) == 2
        assert project.import_report["mode"] == "frozen"


class TestRefusals:
    def test_another_scheme(self, voc):
        with pytest.raises(Invalid) as exc:
            edition(voc, vocabulary("2", {"a": "A"}, scheme="https://example.org/other"))
        assert exc.value.field == "file"

    def test_same_version(self, voc):
        with pytest.raises(Conflict):
            edition(voc, vocabulary("1", {"a": "A"}))

    def test_a_file_without_version_needs_one(self, voc):
        with pytest.raises(Invalid) as exc:
            edition(voc, vocabulary(None, {"a": "A"}))
        assert exc.value.field == "version"
        assert edition(voc, vocabulary(None, {"a": "A"}), version="2")["edition"]["version"] == "2"

    def test_only_frozen_projects(self, world):
        users, _ = world
        project, _ = VocabularyImportService(users["owner"]).run(vocabulary("1", {"a": "A"}), "v.ttl", "cont", "continued",
                                                                 namespace=C)
        with pytest.raises(Conflict):
            EditionImportService(users["owner"]).run(project, vocabulary("2", {"a": "A"}), "v.ttl")


class TestOntology:
    def test_an_ontology_edition_adds_a_class(self, world):
        users, _ = world
        head = ("@prefix owl: <http://www.w3.org/2002/07/owl#> . @prefix dcterms: <http://purl.org/dc/terms/> .\n"
                '<https://example.org/o> a owl:Ontology ; dcterms:title "O"@en ; owl:versionInfo "{v}" .\n'
                "<https://example.org/o/A> a owl:Class .\n")
        project, _ = OntologyImportService(users["owner"]).run(head.format(v="1").encode(), "o.ttl", "o", "frozen")
        content = (head.format(v="2") + "<https://example.org/o/B> a owl:Class .\n").encode()
        report = EditionImportService(users["owner"]).run(project, content, "o.ttl")
        assert report["edition"]["added"]["total"] == 1 and ReleaseService.latest(project).version == "2"


    def test_the_same_kur_file_again_changes_nothing(self, world):
        """Stored rows and freshly mapped rows share the list shape of domain and range (WP-132)."""
        users, _ = world
        content = KUR.read_bytes()
        project, _ = OntologyImportService(users["owner"]).run(content, KUR.name, "kur", "frozen")
        report = EditionImportService(users["owner"]).run(project, content, KUR.name, version="2")["edition"]
        assert (report["changed"]["total"], report["added"]["total"], report["removed"]["total"]) == (0, 0, 0)


class TestApi:
    @pytest.mark.parametrize("actor,expected", [
        ("anonymous", 401), ("other", 404), ("viewer", 403), ("editor", 403), ("owner", 200)])
    def test_permissions(self, voc, actor, expected):
        users, _ = voc
        upload = SimpleUploadedFile("v.ttl", vocabulary("2", {"a": "A"}), content_type="text/turtle")
        response = client_for(actor, users).post("/api/projects/voc/import/edition", {"file": upload, "dry_run": "true"})
        assert response.status_code == expected
        if expected == 200:
            assert response.json()["report"]["edition"]["removed"]["total"] == 2


def test_thesaurus_seed_edition(world):
    """Acceptance: three concepts changed, one added, one removed; release 2 holds the removed one as deprecated (time budget)."""
    users, _ = world
    content = SEED.read_bytes()
    project, _ = VocabularyImportService(users["owner"]).run(content, SEED.name, "thesaurus", "frozen")
    graph = Graph().parse(data=content, format="turtle")
    parents = set(graph.objects(None, SKOS.broader))
    other = {o for p, o in graph.predicate_objects() if p not in (SKOS.narrower, SKOS.hasTopConcept)}  # narrower is derived
    leaves = sorted(c for c in graph.subjects(RDF.type, SKOS.Concept) if c not in parents and c not in other)
    for concept in leaves[:3]:
        graph.add((concept, SKOS.altLabel, Literal("edition 2", lang="de")))
    removed = leaves[3]
    for triple in list(graph.triples((removed, None, None))) + list(graph.triples((None, None, removed))):
        graph.remove(triple)
    added = URIRef(THESAURUS + "/NEW001")
    graph += [(added, RDF.type, SKOS.Concept), (added, SKOS.inScheme, URIRef(THESAURUS)),
              (added, SKOS.prefLabel, Literal("Neu", lang="de"))]
    graph.add((URIRef(THESAURUS), OWL.versionInfo, Literal("2")))
    started = time.monotonic()
    report = EditionImportService(users["owner"]).run(project, graph.serialize(format="turtle").encode(), "t.ttl")["edition"]
    assert time.monotonic() - started < 30
    assert (report["changed"]["total"], report["added"]["total"], report["removed"]["total"]) == (3, 1, 1)
    snapshot = {r["local_id"]: r["status"] for r in ReleaseService.get(project, "2").snapshot["resources"]}
    assert snapshot[str(removed)] == "deprecated" and snapshot[str(added)] == "active"
