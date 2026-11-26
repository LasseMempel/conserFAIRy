"""WP-078, ADR-0027: error codes and params in the error body, the converted importer and validation errors, i18n key coverage.

WP-113 extends `test_every_code_has_a_text_in_both_languages` by converting more services; the test finds codes by grep.
"""

import json
import re
from pathlib import Path

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from rdflib import Graph

from core.schemas.errors import CodedValueError
from core.services.errors import PYDANTIC_CODES, ErrorItem, Invalid, ServiceError
from core.services.importers.ontology import OntologyImportService
from core.services.importers.profile import ProfileImportService
from core.services.importers.rdf import RdfReader
from core.services.importers.shacl import ShaclProfileMapper
from core.services.importers.vocabulary import VocabularyImportService
from core.services.resources import ResourceService
from core.testing import client_for

CORE = Path(__file__).resolve().parent
I18N = CORE.parents[1] / "frontend" / "src" / "i18n"
# Areas of ADR-0027 codes (WP-113 adds its areas here). A code is any string literal `"<area>.<case>"` in core/ (outside tests):
# `code="…"`, `CodedValueError("…"`, `ErrorItem(text, "…")`, `self.fail("…", …)`.
AREAS = (
    "import",
    "skos",
    "owl",
    "shacl",
    "text",
    "resource",
    "scheme",
    "header",
    "project",
    "edition",
    "export",
    "validation",
    "throttle",
    "release",
    "member",
    "profile",
    "record",
    "source",
    "reuse",
    "organisation",
)
CODE = re.compile(rf'"((?:{"|".join(AREAS)})(?:\.[a-z_]+)+)"')

SKOS = """@prefix skos: <http://www.w3.org/2004/02/skos/core#> . @prefix dcterms: <http://purl.org/dc/terms/> .
@prefix owl: <http://www.w3.org/2002/07/owl#> . @prefix ex: <https://example.org/voc/> .
ex:scheme a skos:ConceptScheme ; dcterms:title "Test"@en .
"""
OWL = """@prefix owl: <http://www.w3.org/2002/07/owl#> . @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix dcterms: <http://purl.org/dc/terms/> . @prefix ex: <https://example.org/onto/> .
<https://example.org/onto> a owl:Ontology ; dcterms:title "O"@en .
"""
SHACL = """@prefix sh: <http://www.w3.org/ns/shacl#> . @prefix cfy: <https://www.w3id.org/conserfairy/ns/profile#> .
@prefix dcterms: <http://purl.org/dc/terms/> . @prefix owl: <http://www.w3.org/2002/07/owl#> . @prefix ex: <https://example.org/onto/> .
<https://example.org/shapes> a cfy:Profile ; dcterms:title "P"@en ; cfy:ontology <https://example.org/onto> ; cfy:rootShape ex:Root .
ex:Root a sh:NodeShape ; sh:targetClass ex:Doc .
"""


def codes_in_core() -> set[str]:
    found = set(PYDANTIC_CODES.values())
    for path in CORE.rglob("*.py"):
        if path.name.startswith("tests") or "migrations" in path.parts:
            continue
        found.update(CODE.findall(path.read_text()))
    return found


def i18n_keys(language: str) -> set[str]:
    def flatten(node: dict, prefix: str) -> set[str]:
        keys = set()
        for key, value in node.items():
            keys |= flatten(value, f"{prefix}{key}.") if isinstance(value, dict) else {f"{prefix}{key}"}
        return keys

    return flatten(json.loads((I18N / f"{language}.json").read_text())["errors"], "")


def rejected(run) -> Invalid:
    with pytest.raises(Invalid) as exc:
        run()
    return exc.value


def vocabulary(body: str):
    return lambda: VocabularyImportService().run((SKOS + body).encode(), "v.ttl", "codes", "frozen", dry_run=True)


def ontology(body: str):
    return lambda: OntologyImportService().run((OWL + body).encode(), "o.ttl", "codes", "frozen", dry_run=True)


def shacl(body: str):
    return lambda: ShaclProfileMapper(Graph().parse(data=SHACL + body, format="turtle")).map()


@pytest.fixture(autouse=True)
def _offline(no_network):
    """Importer tests run with the network blocked."""


# --- mechanism ------------------------------------------------------------------------------------
class TestBody:
    def test_code_params_and_items_are_added_old_keys_stay(self):
        error = Invalid(
            "Import rejected.",
            ["plain", ErrorItem("x: twice", "skos.pref_label_twice", {"label": {"de": "Riss"}})],
            field="file",
            code="import.rejected",
            params={"n": 1},
        )
        assert error.body() == {
            "detail": "Import rejected.",
            "errors": ["plain", "x: twice"],
            "field": "file",
            "code": "import.rejected",
            "params": {"n": 1},
            "items": [
                {"code": None, "params": {}, "text": "plain"},
                {"code": "skos.pref_label_twice", "params": {"label": {"de": "Riss"}}, "text": "x: twice"},
            ],
        }

    def test_an_unconverted_error_keeps_its_body(self):
        assert ServiceError("Released projects cannot be deleted.").body() == {
            "detail": "Released projects cannot be deleted."
        }
        assert ServiceError("Stale.", extra={"current": {"a": 1}}).body() == {"current": {"a": 1}, "detail": "Stale."}

    @pytest.mark.parametrize("key", ["code", "params", "items", "detail"])
    def test_extra_must_not_collide_with_body_keys(self, key):
        with pytest.raises(ValueError, match="body keys"):
            ServiceError("x", extra={key: 1})

    def test_coded_value_error_through_resource_validation(self):
        error = rejected(
            lambda: ResourceService.validate(
                "skos:Concept", {"prefLabel": {"de": "bad\x00"}, "altLabel": {"Deutsch": ["x"]}}
            )
        )
        assert error.code == "resource.invalid"
        assert {(i.code, i.params.get("field")) for i in error.items} == {
            ("text.control_characters", "prefLabel.de"),
            ("text.language_tag", "altLabel"),
        }
        tag = next(i for i in error.items if i.code == "text.language_tag")
        assert tag.params["tag"] == "Deutsch" and "invalid language tag: 'Deutsch'" in tag.text

    def test_pydantic_types_get_validation_codes(self):
        error = rejected(lambda: ResourceService.validate("skos:Concept", {"prefLabel": {"de": "x" * 501}, "bogus": 1}))
        codes = {i.code: i.params for i in error.items}
        assert codes["validation.string_too_long"]["max_length"] == 500 and "validation.extra_forbidden" in codes

    def test_coded_value_error_is_a_value_error_with_type_and_params(self):
        error = CodedValueError("text.one_language", "{name} needs a value", {"name": "title"})
        assert isinstance(error, ValueError) and (error.type, error.context, str(error)) == (
            "text.one_language",
            {"name": "title"},
            "title needs a value",
        )

    def test_api_body_and_ninja_request_validation_carry_codes(self, world):
        users, _ = world
        client = client_for("other", users)
        response = client.post(
            "/api/projects/import/vocabulary",
            {"slug": "codes", "mode": "frozen", "file": SimpleUploadedFile("v.csv", b"a,b")},
        )
        body = response.json()
        assert (
            response.status_code == 422
            and body["code"] == "import.file_type"
            and body["detail"] == "Unsupported file type."
        )
        assert body["items"][0]["code"] == "import.file_type_hint" and ".ttl" in body["params"]["allowed"]
        created = client.post(
            "/api/projects",
            {"slug": "codes", "kind": "vocabulary", "title": {"en": "bad\x00"}},
            content_type="application/json",
        )
        assert created.status_code == 422
        assert any(item["type"] == "text.control_characters" for item in created.json()["detail"])


# --- converted errors -----------------------------------------------------------------------------
class TestImporterCodes:
    @pytest.mark.parametrize(
        "run,code,item",
        [
            (
                vocabulary('ex:c a skos:Concept ; skos:prefLabel "Riss"@de, "Sprung"@de .'),
                "import.rejected",
                "skos.pref_label_twice",
            ),
            (vocabulary("ex:c a skos:Concept ."), "import.rejected", "skos.pref_label_missing"),
            (
                vocabulary('ex:c a skos:Concept ; skos:prefLabel "C"@de ; skos:broader "text" .'),
                "import.rejected",
                "import.literal_not_iri",
            ),
            (
                vocabulary('ex:c a skos:Concept ; skos:prefLabel "C"@de ; skos:broader [ a skos:Concept ] .'),
                "import.rejected",
                "import.blank_node",
            ),
            (
                vocabulary('ex:c a skos:Concept ; skos:prefLabel "C"@de ; skos:definition ex:d .'),
                "import.rejected",
                "import.iri_not_literal",
            ),
            (
                vocabulary('ex:c a skos:Concept ; skos:prefLabel "C"@de ; skos:definition "a"@de, "b"@de .'),
                "import.rejected",
                "import.language_twice",
            ),
            (
                vocabulary('ex:c a skos:Concept ; skos:prefLabel "C"@de ; skos:broader ex:a, ex:b .'),
                "import.rejected",
                "import.value_twice",
            ),
            (
                vocabulary(
                    'ex:c a skos:Concept ; skos:prefLabel "C"@de ; skos:broader ex:a . ex:b skos:narrower ex:c . '
                    'ex:a a skos:Concept ; skos:prefLabel "A"@de . ex:b a skos:Concept ; skos:prefLabel "B"@de .'
                ),
                "import.rejected",
                "skos.several_parents",
            ),
            (
                vocabulary(
                    'ex:c a skos:Concept ; skos:prefLabel "C"@de ; owl:deprecated true ; dcterms:isReplacedBy ex:c .'
                ),
                "import.rejected",
                "import.replaces_itself",
            ),
            (vocabulary('ex:scheme owl:versionInfo "version 2" .'), "import.rejected", "import.version_invalid"),
            (
                vocabulary("ex:scheme owl:versionIRI <https://e.org/1>, <https://e.org/2> ."),
                "import.rejected",
                "import.version_iri_invalid",
            ),
            (
                vocabulary('ex:c a skos:Concept ; skos:prefLabel "C‮"@de .'),
                "import.rejected",
                "text.invisible_characters",
            ),
            (vocabulary('ex:scheme dcterms:title "T\x01"@de .'), "import.rejected", "text.control_characters"),
            (
                vocabulary(
                    'ex:c a skos:Concept ; skos:prefLabel "C"@de ; skos:broader ex:d . ex:d a skos:Concept ; skos:prefLabel "D"@de ; '
                    "skos:broader ex:c ."
                ),
                "import.rejected",
                "resource.cycle",
            ),
            (vocabulary("ex:other a skos:ConceptScheme ."), "import.scheme_several", "import.element"),
            (
                lambda: VocabularyImportService().run(
                    b"@prefix ex: <https://e.org/> . ex:a ex:b ex:c .", "v.ttl", "codes", "frozen"
                ),
                "import.scheme_missing",
                None,
            ),
            (
                ontology('ex:X a owl:Class, owl:ObjectProperty ; rdfs:label "X"@en .'),
                "import.rejected",
                "owl.class_and_property",
            ),
            (
                ontology("ex:p a owl:ObjectProperty, owl:DatatypeProperty ."),
                "import.rejected",
                "owl.two_property_kinds",
            ),
            (
                lambda: OntologyImportService().run(
                    b"@prefix ex: <https://e.org/> . ex:a ex:b ex:c .", "o.ttl", "codes", "frozen"
                ),
                "import.ontology_missing",
                None,
            ),
            (
                shacl('ex:Root sh:property [ sh:path ex:p ; sh:name "a"@en, "b"@en ] .'),
                "import.rejected",
                "import.language_twice",
            ),
            (
                shacl('ex:Root sh:property [ sh:path ex:p ; sh:name "a"@en ; sh:order "x" ] .'),
                "import.rejected",
                "shacl.not_integer",
            ),
            (
                lambda: ShaclProfileMapper(
                    Graph().parse(data=SHACL.replace("cfy:ontology <https://example.org/onto> ;", ""), format="turtle")
                ).map(),
                "import.rejected",
                "shacl.ontology_missing",
            ),
            (lambda: RdfReader().read(b"not turtle <<<", "v.ttl"), "import.unreadable", "import.unreadable_hint"),
            (
                lambda: RdfReader().read(b'{"@context": "https://e.org/c"}', "v.jsonld"),
                "import.remote_context",
                "import.remote_context_hint",
            ),
            (lambda: RdfReader(max_bytes=1).read(b"ab", "v.ttl"), "import.too_large", None),
            (
                lambda: ProfileImportService().run(SHACL.encode(), "p.ttl", "codes", "frozen"),
                "import.ontology_first",
                "import.ontology_not_available",
            ),
        ],
    )
    def test_code_and_item_code(self, db, run, code, item):
        with pytest.raises(ServiceError) as exc:
            run()
        assert exc.value.code == code, exc.value.body()
        assert item is None or item in {i.code for i in exc.value.items}, exc.value.body()

    def test_pref_label_twice_names_the_concept_and_the_language(self):
        error = rejected(vocabulary('ex:c a skos:Concept ; skos:prefLabel "Riss"@de, "Sprung"@de, "crack"@en .'))
        item = next(i for i in error.items if i.code == "skos.pref_label_twice")
        assert item.params == {"label": {"de": "Riss", "en": "crack"}, "lang": "de"}
        assert item.text == "https://example.org/voc/c prefLabel: more than one value in language 'de'"

    def test_batch_items_name_the_resource(self, db):
        error = rejected(vocabulary('ex:c a skos:Concept ; skos:prefLabel "Riss‮"@de .'))
        item = next(i for i in error.items if i.code == "text.invisible_characters")
        assert item.params["subject"] == {"de": "Riss‮"} and item.text.startswith(
            "https://example.org/voc/c: prefLabel.de: "
        )

    def test_a_namespace_item_carries_the_validator_code(self, world):
        users, _ = world
        error = rejected(
            lambda: VocabularyImportService(users["other"]).run(
                (SKOS + 'ex:c a skos:Concept ; skos:prefLabel "C"@de .').encode(),
                "v.ttl",
                "codes",
                "continued",
                namespace="https://own.org/v",
                addresses="file",
            )
        )
        assert (error.code, error.field) == ("import.namespace_invalid", "namespace") and [
            (i.code, i.text) for i in error.items
        ] == [("project.namespace_end", "a namespace must end with '/' or '#' (other schemes than http(s) also ':')")]


def test_every_code_has_a_text_in_both_languages():
    """ADR-0027 § 7: every code raised in core/ has `errors.<code>` in de.json and en.json."""
    codes = codes_in_core()
    assert {"import.rejected", "skos.pref_label_twice", "text.invisible_characters", "import.element"} <= codes
    for language in ("de", "en"):
        missing = codes - i18n_keys(language)
        assert not missing, f"{language}.json lacks errors.{sorted(missing)}"
