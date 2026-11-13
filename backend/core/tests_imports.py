"""WP-014: SKOS vocabulary import — mapping, strictness (Q27), parser security, modes, API."""
import json
import time

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from rdflib import Graph

from core.models import Project, Resource, ResourceLink
from core.services.errors import Conflict, Invalid, TooLarge
from core.services.importers.rdf import RdfReader
from core.services.importers.skos import SkosMapper
from core.services.importers.vocabulary import VocabularyImportService
from core.services.resources import ResourceService
from core.testing import client_for

EX = "https://example.org/voc/"
PREFIXES = """@prefix skos: <http://www.w3.org/2004/02/skos/core#> . @prefix dcterms: <http://purl.org/dc/terms/> .
@prefix owl: <http://www.w3.org/2002/07/owl#> . @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix vann: <http://purl.org/vocab/vann/> . @prefix ex: <https://example.org/voc/> .
"""
SCHEME = 'ex:scheme a skos:ConceptScheme ; dcterms:title "Test"@en ; dcterms:license <https://creativecommons.org/licenses/by/4.0/> .\n'
GOOD = SCHEME + """
ex:a a skos:Concept ; skos:prefLabel "A"@de ; skos:notation "A-1" ; dcterms:creator "Jane" ; skos:narrower ex:b .
ex:b a skos:Concept ; skos:prefLabel "B"@de, "b"@en ; dcterms:source "Book, p. 1" ; rdfs:seeAlso "a citation", <https://example.org/doc> .
ex:old a skos:Concept ; skos:prefLabel "Alt"@de ; owl:deprecated true ; dcterms:isReplacedBy ex:a ; ex:custom "x" .
"""


def ttl(body: str) -> bytes:
    return (PREFIXES + body).encode()


def mapped(body: str):
    return SkosMapper(Graph().parse(data=ttl(body), format="turtle")).map()


def errors_of(body: str) -> list[str]:
    """The errors a user gets for the whole import (mapping and storing), via a dry run."""
    with pytest.raises(Invalid) as exc:
        VocabularyImportService().run(ttl(body), "v.ttl", "strict", "frozen", dry_run=True)
    return exc.value.errors


@pytest.fixture(autouse=True)
def _offline(no_network):
    """Every test in this module runs with the network blocked."""


# --- mapping --------------------------------------------------------------------------
class TestMapping:
    def test_scheme_concepts_hierarchy_and_report(self):
        result = mapped(GOOD)
        data = {lid.removeprefix(EX): d for _, lid, d in result.items}
        assert result.header == {"title": {"en": "Test"}, "license": "https://creativecommons.org/licenses/by/4.0/"}
        assert data["b"]["broader"] == {"ref": EX + "a"}  # narrower-only hierarchy → broader
        assert data["a"] == {"prefLabel": {"de": "A"}, "notation": "A-1", "creator": ["Jane"]}
        assert data["b"]["seeAlso"] == ["https://example.org/doc"]
        assert result.deprecations == {EX + "old": {"ref": EX + "a"}}
        report = result.report
        assert report["dropped_literal_links"] == [{"subject": EX + "b", "property": "seeAlso", "value": "a citation"}]
        assert report["unknown_predicates"] == {EX + "custom": 1}
        assert report["license"]["found"] == "https://creativecommons.org/licenses/by/4.0/"
        assert (report["concepts"], report["deprecated"], report["version"]) == (3, 1, "1")

    @pytest.mark.parametrize("extra,expected", [
        ('ex:scheme vann:preferredNamespaceUri "https://own.org/ns#" .', "https://own.org/ns#"),
        ("", EX),
    ])
    def test_namespace_detection(self, extra, expected):
        assert mapped(GOOD + extra).detected_namespace == expected

    def test_version_from_owl_version_info(self):
        assert mapped(GOOD + 'ex:scheme owl:versionInfo "2.1" .').version == "2.1"

    def test_no_license_is_reported_as_unknown(self):
        result = mapped(GOOD.replace(" ; dcterms:license <https://creativecommons.org/licenses/by/4.0/>", ""))
        assert result.report["license"]["found"] == "unknown"
        assert "responsible" in result.report["license"]["warning"]


@pytest.mark.django_db
class TestStrictness:
    def test_zero_or_two_schemes(self):
        with pytest.raises(Invalid, match="no skos:ConceptScheme"):
            mapped('ex:a a skos:Concept ; skos:prefLabel "A"@de .')
        with pytest.raises(Invalid, match="more than one"):
            mapped(GOOD + 'ex:other a skos:ConceptScheme ; dcterms:title "O"@en .')

    @pytest.mark.parametrize("label", ["A\u202eevil", "A\u200bB", "\u2066A\u2069"])  # WP-077, S-12
    def test_invisible_characters_in_labels_are_rejected(self, label):
        errors = errors_of(GOOD + f'ex:x a skos:Concept ; skos:prefLabel "{label}"@de .')
        assert any("invisible characters" in e for e in errors), errors

    def test_soft_hyphen_and_zwnj_in_labels_pass(self, db):
        body = GOOD + 'ex:x a skos:Concept ; skos:prefLabel "Stra\u00adße"@de, "Auf\u200clage"@en .'
        _, report = VocabularyImportService().run(ttl(body), "v.ttl", "strict", "frozen", dry_run=True)
        assert report["concepts"] == 4

    @pytest.mark.parametrize("body,needle", [
        ('ex:x a skos:Concept ; skos:notation "X" .', "no skos:prefLabel"),
        ('ex:x a skos:Concept ; skos:prefLabel "X"@de, "Y"@de .', "more than one value in language 'de'"),
        ('ex:x a skos:Concept ; skos:prefLabel "X"@de ; skos:broader ex:a, ex:b .', "more than one value"),
        ('ex:x a skos:Concept ; skos:prefLabel "X"@german-language-tag .', "language tag"),
        ('ex:x a skos:Concept ; skos:prefLabel "X"@de ; skos:related "not an IRI" .', "an IRI is required"),
        ('ex:x a skos:Concept ; skos:prefLabel "X"@de ; dcterms:creator <https://example.org/p> .', "a literal is required"),
        ('ex:a skos:broader ex:b .', "cycle"),  # b is a's child via narrower
        ('ex:x a skos:Concept ; skos:prefLabel "X"@de ; skos:broader ex:a . ex:b skos:narrower ex:x .', "more than one parent"),
        ('ex:x a skos:Concept ; skos:prefLabel "X"@de ; owl:deprecated true ; dcterms:isReplacedBy ex:x .', "replace itself"),
        ('ex:scheme owl:versionInfo "version 2" .', "owl:versionInfo"),
    ])
    def test_invalid_content_rejects_the_file(self, body, needle):
        errors = errors_of(GOOD + body)
        assert any(needle in e for e in errors), errors

    def test_replacement_must_be_an_http_uri(self):
        errors = errors_of(GOOD + 'ex:x a skos:Concept ; skos:prefLabel "X"@de ; owl:deprecated true ; '
                                  'dcterms:isReplacedBy <javascript:alert(1)> .')
        assert any("replaced_by" in e and "http" in e for e in errors), errors

    @pytest.mark.parametrize("flag", ['"false"', "false", '"0"', "ex:a"])
    def test_deprecated_needs_a_true_value(self, flag):
        assert EX + "x" not in mapped(GOOD + f'ex:x a skos:Concept ; skos:prefLabel "X"@de ; owl:deprecated {flag} .').deprecations

    def test_all_errors_are_listed(self):
        assert len(errors_of(GOOD + 'ex:x a skos:Concept . ex:y a skos:Concept .')) == 2

    def test_cycles_and_unknown_parents_are_rejected_on_store(self, db):
        project = Project.objects.create(slug="cyc", kind="vocabulary", origin="frozen", title={"en": "c"})
        result = mapped(SCHEME + """ex:a a skos:Concept ; skos:prefLabel "A"@de ; skos:broader ex:b .
            ex:b a skos:Concept ; skos:prefLabel "B"@de ; skos:broader ex:a .
            ex:c a skos:Concept ; skos:prefLabel "C"@de ; skos:broader <https://elsewhere.org/p> .""")
        with pytest.raises(Invalid) as exc:
            ResourceService(project).bulk_create(result.items)
        assert any("cycle" in e for e in exc.value.errors)


# --- parser security (ADR-0018) ----------------------------------------------------------
class TestParserSecurity:
    def test_turtle_owl_imports_is_not_fetched(self):
        graph = RdfReader().read(ttl(GOOD + "ex:scheme owl:imports <http://example.org/remote.ttl> ."), "v.ttl")
        assert len(graph) > 0  # parsed; no_network asserts that nothing was fetched

    @pytest.mark.parametrize("context", ['"http://example.org/context.jsonld"', '["https://schema.org/"]',
                                         '{"@import": "http://example.org/c.jsonld"}'])
    def test_json_ld_remote_context_is_rejected_before_parsing(self, context):
        document = f'{{"@context": {context}, "@id": "{EX}a", "@type": "http://www.w3.org/2004/02/skos/core#Concept"}}'
        with pytest.raises(Invalid, match="Remote JSON-LD contexts"):
            RdfReader().read(document.encode(), "v.jsonld")

    def test_json_ld_nested_remote_context_is_rejected(self):
        document = {"@graph": [{"@context": "http://example.org/c", "@id": EX + "a"}]}
        with pytest.raises(Invalid, match="Remote JSON-LD contexts"):
            RdfReader().read(json.dumps(document).encode(), "v.json")

    def test_json_ld_with_embedded_context_is_parsed(self):
        document = {"@context": {"skos": "http://www.w3.org/2004/02/skos/core#"}, "@id": EX + "a", "@type": "skos:Concept"}
        assert len(RdfReader().read(json.dumps(document).encode(), "v.jsonld")) == 1

    def test_rdf_xml_external_entities_are_not_resolved(self, tmp_path):
        secret = tmp_path / "secret.txt"
        secret.write_text("TOP-SECRET")
        xml = f"""<?xml version="1.0"?>
<!DOCTYPE rdf:RDF [<!ENTITY file SYSTEM "file://{secret}"><!ENTITY web SYSTEM "http://example.org/evil">]>
<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns:skos="http://www.w3.org/2004/02/skos/core#">
  <skos:Concept rdf:about="{EX}a"><skos:prefLabel>&file;&web;</skos:prefLabel></skos:Concept>
</rdf:RDF>""".encode()
        graph = RdfReader().read(xml, "v.rdf")
        assert "TOP-SECRET" not in graph.serialize(format="nt")

    def test_rdf_xml_entity_expansion_bomb_fails_cleanly(self):
        # Each level expands to ten of the previous one: 10^8 copies of "lol" (billion laughs).
        entities = '<!ENTITY a0 "lol">' + "".join(f'<!ENTITY a{i} "{f"&a{i - 1};" * 10}">' for i in range(1, 9))
        xml = f"""<?xml version="1.0"?><!DOCTYPE rdf:RDF [{entities}]>
<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns:skos="http://www.w3.org/2004/02/skos/core#">
<skos:Concept rdf:about="{EX}a"><skos:prefLabel>&a8;</skos:prefLabel></skos:Concept></rdf:RDF>""".encode()
        start = time.perf_counter()
        with pytest.raises(Invalid) as exc:
            RdfReader().read(xml, "v.rdf")
        assert "amplification" in exc.value.errors[0]
        assert time.perf_counter() - start < 2  # rdflib's own path needed minutes (DoS)

    def test_size_limit_and_unreadable_files(self):
        with pytest.raises(TooLarge):
            RdfReader(max_bytes=10).read(ttl(GOOD), "v.ttl")
        with pytest.raises(Invalid, match="Unsupported file type"):
            RdfReader().read(b"%PDF-1.4", "v.pdf")
        with pytest.raises(Invalid, match="could not be read as RDF") as exc:
            RdfReader().read(b"this is not turtle <<<", "v.ttl")
        assert "Traceback" not in " ".join(exc.value.errors)


# --- modes ---------------------------------------------------------------------------------------
class TestModes:
    def run(self, user, mode: str, slug: str = "voc-import", **kwargs):
        return VocabularyImportService(user).run(ttl(GOOD), "v.ttl", slug, mode, **kwargs)

    def test_frozen_import(self, world):
        users, _ = world
        project, report = self.run(users["other"], "frozen")
        assert (project.origin, project.status, project.namespace, project.uri) == ("frozen", "released", None, EX + "scheme")
        assert {**project.import_report, "warnings": []} == report and project.releases.get().version == "1"
        assert project.provenance[0]["source_uri"] == EX + "scheme" and project.memberships.get().role == "owner"
        with pytest.raises(Conflict, match="read-only"):
            ResourceService(project).create("skos:Concept", None, {"prefLabel": {"de": "neu"}})

    def test_detail_carries_the_report_list_does_not(self, world):
        users, _ = world
        project, report = self.run(users["other"], "frozen")
        client = client_for("other", users)
        assert client.get(f"/api/projects/{project.slug}").json()["import_report"] == {k: v for k, v in report.items() if k != "warnings"}
        listed = next(p for p in client.get("/api/projects").json() if p["slug"] == project.slug)
        assert "import_report" not in listed

    def test_continued_import(self, world):
        users, _ = world
        project, _ = self.run(users["other"], "continued")
        assert project.namespace == EX
        service = ResourceService(project)
        minted = service.create("skos:Concept", None, {"prefLabel": {"de": "neu"}})
        assert len(minted.local_id) == 6
        with pytest.raises(Conflict, match="release"):
            service.delete(EX + "b")  # imported = published (base release)
        old = Resource.objects.get(project=project, local_id=EX + "old")
        assert (old.status, old.replaced_by) == ("deprecated", {"ref": EX + "a"})
        assert ResourceLink.objects.filter(source=old, target__local_id=EX + "a").exists()

    def test_continued_with_confirmed_namespace(self, world):
        users, _ = world
        project, _ = self.run(users["other"], "continued", namespace="https://own.org/v/")
        assert project.namespace == "https://own.org/v/"

    @pytest.mark.parametrize("namespace", ["https://own.org/v", "https://www.w3id.org/conserfairy/x/"])
    def test_invalid_namespace(self, world, namespace):
        users, _ = world
        with override_settings(BASE_URI="https://www.w3id.org/conserfairy/"), pytest.raises(Invalid) as error:
            self.run(users["other"], "continued", namespace=namespace)
        assert error.value.field == "namespace"

    def test_dry_run_stores_nothing(self, world):
        users, _ = world
        project, report = self.run(users["other"], "continued", dry_run=True)
        assert project is None and report["concepts"] == 3 and report["detected_namespace"] == EX
        assert not Project.objects.filter(slug="voc-import").exists()

    def test_taken_slug(self, world):
        users, _ = world
        with pytest.raises(Conflict) as error:
            self.run(users["other"], "frozen", slug="public-vocab")
        assert error.value.field == "slug"


# --- API ------------------------------------------------------------------------------------------
URL = "/api/projects/import/vocabulary"


def upload(client, content: bytes = None, name: str = "v.ttl", **fields):
    data = {"slug": "api-import", "mode": "frozen", **fields, "file": SimpleUploadedFile(name, content or ttl(GOOD))}
    return client.post(URL, data)


class TestApi:
    def test_anonymous_is_denied(self, world):
        users, _ = world
        assert upload(client_for("anonymous", users)).status_code == 401

    def test_logged_in_user_imports_and_becomes_owner(self, world):
        users, _ = world
        response = upload(client_for("other", users), visibility="public")
        assert response.status_code == 201, response.content
        body = response.json()
        assert body["project"]["role"] == "owner" and body["project"]["visibility"] == "public"
        assert body["report"]["concepts"] == 3

    def test_dry_run_returns_200_and_report(self, world):
        users, _ = world
        response = upload(client_for("other", users), mode="continued", dry_run="true")
        assert response.status_code == 200 and response.json()["project"] is None

    @override_settings(UPLOAD_MAX_BYTES=100)
    def test_too_large_is_413(self, world):
        users, _ = world
        assert upload(client_for("other", users)).status_code == 413

    @pytest.mark.parametrize("content,name", [(b"not rdf", "v.ttl"), (b"%PDF", "v.pdf")])
    def test_unreadable_is_422_with_message(self, world, content, name):
        users, _ = world
        response = upload(client_for("other", users), content, name)
        assert response.status_code == 422 and response.json()["detail"]

    def test_deeply_nested_json_ld_is_422(self, world):  # WP-077, AUDIT-9
        users, _ = world
        response = upload(client_for("other", users), b'{"@id": "http://e/x", "http://e/p": ' * 5000 + b"1" + b"}" * 5000, "v.jsonld")
        assert response.status_code == 422 and "could not be read" in response.json()["detail"]

    def test_invisible_characters_in_a_label_are_422(self, world):  # WP-077, S-12
        users, _ = world
        response = upload(client_for("other", users), ttl(GOOD + 'ex:x a skos:Concept ; skos:prefLabel "A\u202eevil"@de .'))
        assert response.status_code == 422 and "invisible characters" in response.content.decode()

    @pytest.mark.parametrize("fields", [{"mode": "reused"}, {"slug": "Bad Slug"}, {"slug": "import"}])
    def test_invalid_form_is_422(self, world, fields):
        users, _ = world
        assert upload(client_for("other", users), **fields).status_code == 422

    def test_csrf_is_required(self, world):
        from django.test import Client

        users, _ = world
        client = Client(enforce_csrf_checks=True)
        client.force_login(users["other"])
        assert upload(client).status_code == 403


def test_seed_command_imports_the_thesaurus(db):
    """Acceptance: 1024 concepts with original URIs, creators/sources and the scheme data; idempotent."""
    from django.core.management import call_command

    call_command("seed_vocabulary", "../fixtures/seeds/conservationthesaurus.ttl", slug="conservationthesaurus")
    call_command("seed_vocabulary", "../fixtures/seeds/conservationthesaurus.ttl", slug="conservationthesaurus")
    project = Project.objects.get(slug="conservationthesaurus")
    assert (project.origin, project.visibility, project.resources.count()) == ("frozen", "public", 1024)
    assert project.title["de"].startswith("Konservierungs") and "contributor" in project.metadata
    concept = project.resources.get(local_id="https://www.w3id.org/archlink/terms/conservationthesaurus/A14228")
    assert concept.data["creator"] and concept.data["source"] and concept.data["notation"] == "A14228"
    assert len(project.import_report["dropped_literal_links"]) == 19
