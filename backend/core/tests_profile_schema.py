"""WP-017: JSON Schemas + UI schema from profiles, record validation (block vs warn, ADR-0021), SHACL export and round trip."""

import json
from pathlib import Path

import pytest
from django.core.management import call_command
from jsonschema import Draft202012Validator
from rdflib import RDF, Graph, URIRef

from core.models import Membership, Profile, Project
from core.services.errors import Invalid
from core.services.exporters.shacl import ShaclProfileWriter
from core.services.identifiers import UriBuilder
from core.services.importers.shacl_fields import CFY
from core.services.profile_schema import ProfileSchemaBuilder
from core.services.profiles import ProfileService
from core.services.record_forms import effective_fields
from core.services.record_validation import RecordValidator
from core.services.releases import ReleaseService
from core.testing.profiles import GOOD, content, first_form, import_profile, reimport, validated_form
from core.testing import client_for
from core.testing.records import BACK_KEY, INT, LIST_KEY, OBJECT

EX = "https://example.org/onto/"
FIELD_NOTE = {"path": [{"property": EX + "name"}], "label": {"en": "Note"}, "value_kind": "text", "widget": "text"}
CRM = "http://www.cidoc-crm.org/cidoc-crm/"
XSD = "http://www.w3.org/2001/XMLSchema#"
PAGES = {EX + "Doc", EX + "Obj"}  # objects have a page: `P70_documents@Obj` links records (WP-227)


def field(path, kind, **extra):
    widget = {
        "text": "text",
        "number": "number",
        "date": "date",
        "uri": "text",
        "text_or_uri": "text",
        "concept": "picker",
        "entity": "details",
    }[kind]
    return {
        "path": [{"property": p} if isinstance(p, str) else p for p in path],
        "value_kind": kind,
        "widget": widget,
        **extra,
    }


FIELDS = validated_form(
    [
        field([EX + "title"], "text", label={"en": "Title"}, obligation="mandatory", order=1),
        field([CRM + "P4_has_time-span", CRM + "P82_at_some_time_within"], "date", label={"en": "Date"}, order=2),
        field(
            [CRM + "P2_has_type"],
            "concept",
            label={"en": "Type"},
            order=3,
            bindings=[{"scheme": "https://example.org/voc", "roots": []}],
        ),
        field(
            [CRM + "P43_has_dimension"], "number", label={"en": "Size"}, repeat_at=0, obligation="recommended", order=4
        ),
        field(
            [{"property": CRM + "P70_documents", "class": EX + "Part"}],
            "entity",
            label={"en": "Part"},
            target_class=EX + "Part",
            repeat_at=0,
            order=5,
        ),
        field(
            [{"property": CRM + "P70_documents", "class": EX + "Part"}, CRM + "P3_has_note"],
            "text",
            label={"en": "Note"},
            obligation="mandatory",
            order=6,
        ),
        field(
            [{"property": CRM + "P70_documents", "class": EX + "Obj"}],
            "entity",
            label={"en": "Object"},
            target_class=EX + "Obj",
            order=7,
        ),
        field(
            [CRM + "P91_has_unit"],
            "uri",
            label={"en": "Unit"},
            options=["http://qudt.org/vocab/unit/M"],
            widget="select",
            order=8,
        ),
        field([CRM + "P67_refers_to"], "uri", label={"en": "See also"}, order=9),
    ],
    [],
)["fields"]
IRIS = json.loads((Path(__file__).resolve().parents[2] / "frontend/src/test/fixtures/iri-samples.json").read_text())


def codes(issues):
    return [(i["path"], i["level"], i["code"]) for i in issues]


@pytest.fixture(autouse=True)
def _offline(no_network):
    """Parsers never fetch (ADR-0018)."""


# --- builder ------------------------------------------------------------------------------------------
class TestBuilder:
    def test_structure_per_field_kind(self):
        schema = ProfileSchemaBuilder(FIELDS, PAGES).structure()
        Draft202012Validator.check_schema(schema)
        props = schema["properties"]
        assert props["title"] == {"type": "string", "maxLength": 10_000}
        assert props["P4_has_time-span"]["properties"]["P82_at_some_time_within"]["format"] == "date"
        assert props["P2_has_type"] == {"$ref": "#/$defs/concept"}
        assert props["P43_has_dimension"] == {"type": "array", "items": {"type": "number"}}
        part = props["P70_documents@Part"]
        assert part["type"] == "array" and part["items"]["properties"] == {
            "P3_has_note": {"type": "string", "maxLength": 10_000}
        }
        assert props["P70_documents@Obj"] == {"$ref": "#/$defs/reference"} and schema["additionalProperties"] is False
        assert "required" not in schema

    def test_inverse_step_field(
        self,
    ):  # WP-136: a reverse relation added in the designer, saved as `{property, inverse: true}`
        step = {"property": CRM + "P108_has_produced", "inverse": True, "class": EX + "Production"}
        fields = validated_form(
            [
                field([step], "entity", label={"en": "was produced by"}, target_class=EX + "Production"),
                field([step, CRM + "P3_has_note"], "text", label={"en": "Note"}),
            ]
        )["fields"]
        assert fields[0]["path"] == [step] and fields[0]["label"] == {"en": "was produced by"}
        builder = ProfileSchemaBuilder(fields, PAGES)
        part = builder.structure()["properties"]["^P108_has_produced"]
        assert part["properties"] == {"P3_has_note": {"type": "string", "maxLength": 10_000}}
        assert builder.ui()["^P108_has_produced"]["ui:title"] == {"en": "was produced by"}
        assert RecordValidator(fields, PAGES).check({"^P108_has_produced": {"P3_has_note": "made in 1900"}}) == []

    def test_conformance_adds_required_and_min_items(self):
        schema = ProfileSchemaBuilder(FIELDS, PAGES).conformance()
        Draft202012Validator.check_schema(schema)
        assert schema["required"] == ["title", "P43_has_dimension"]
        assert schema["properties"]["P43_has_dimension"]["minItems"] == 1
        assert schema["properties"]["P70_documents@Part"]["items"]["required"] == ["P3_has_note"]

    def test_ui_schema(self):
        ui = ProfileSchemaBuilder(FIELDS, PAGES).ui()
        assert ui["ui:order"][:3] == ["title", "P4_has_time-span", "P2_has_type"]
        assert ui["title"] == {"ui:title": {"en": "Title"}, "ui:widget": "text", "ui:obligation": "mandatory"}
        assert (
            ui["P4_has_time-span"]["ui:step"] is True
            and ui["P4_has_time-span"]["P82_at_some_time_within"]["ui:widget"] == "date"
        )
        assert ui["P70_documents@Part"]["items"]["P3_has_note"]["ui:title"] == {"en": "Note"}
        # WP-227: the pages decide; no stored mode
        assert (ui["P70_documents@Part"]["ui:relation"], ui["P70_documents@Obj"]["ui:relation"]) == ("part", "records")
        assert "ui:nesting" not in json.dumps(ui) and "ui:relation" not in ui["title"]
        alone = ProfileSchemaBuilder(FIELDS, {EX + "Doc"}).ui()  # without a page of objects they are parts too
        assert alone["P70_documents@Obj"]["ui:relation"] == "part"
        assert ui["P2_has_type"]["ui:bindings"][0]["scheme"] == "https://example.org/voc"
        assert ui["ui:lists"] == []

    def test_ui_bindings_fall_back_to_the_term_class_default(self):  # WP-158, ADR-0029 § 4
        material, kind = EX + "Material", EX + "Kind"
        default = [{"scheme": "https://example.org/materials"}]
        own = [{"scheme": "https://example.org/own"}]
        form = validated_form(
            [
                field([CRM + "P45_consists_of"], "concept", label={"en": "Material"}, target_class=material, order=1),
                field([CRM + "P46_is_composed_of"], "concept", target_class=material, bindings=own, order=2),
                field([CRM + "P2_has_type"], "concept", target_class=kind, order=3),
            ]
        )
        form["vocabulary_defaults"] = [{"term_class": material, "bindings": default}]
        ui = ProfileSchemaBuilder(effective_fields(form), PAGES).ui()
        assert [b["scheme"] for b in ui["P45_consists_of"]["ui:bindings"]] == ["https://example.org/materials"]
        assert [b["scheme"] for b in ui["P46_is_composed_of"]["ui:bindings"]] == ["https://example.org/own"]
        assert "ui:bindings" not in ui["P2_has_type"]  # another term class is unaffected

    @pytest.mark.parametrize("target", ["not an iri", "javascript:alert(1)"])
    def test_term_class_must_be_an_iri(self, target):
        with pytest.raises(Invalid):
            validated_form([field([CRM + "P2_has_type"], "concept", target_class=target)])

    def test_ui_schema_lists_linked_lists(self):  # WP-156: the record page shows them, "+ add" presets `back`
        ui = ProfileSchemaBuilder(OBJECT["fields"], {OBJECT["class"], INT}).ui()
        assert LIST_KEY not in ui["ui:order"]
        assert ui["ui:lists"] == [
            {
                "key": LIST_KEY,
                "ui:title": {"en": "Interventions", "de": "Interventions (de)"},
                "ui:obligation": "mandatory",
                "ui:targetClass": INT,
                "back": BACK_KEY,
            }
        ]


# --- validator ----------------------------------------------------------------------------------------
@pytest.mark.django_db
class TestValidator:
    def test_empty_record_warns_per_missing_top_level_field(self):
        assert codes(RecordValidator(FIELDS, PAGES).check({})) == [
            ("/title", "violation", "field.missing"),
            ("/P43_has_dimension", "warning", "field.recommended"),
        ]

    def test_wrong_value_shapes_block(self):
        validator = RecordValidator(FIELDS, PAGES)
        for record in (
            {"P2_has_type": 5},
            {"unknown": "x"},
            {"P43_has_dimension": [{"a": 1}]},
            {"P2_has_type": {"text": ""}},
        ):
            with pytest.raises(Invalid, match="structure"):
                validator.check(record)

    def test_concept_variants_only_warn(self):
        record = {"title": "t", "P43_has_dimension": [1.5], "P2_has_type": {"text": "Korrosion", "lang": "de"}}
        assert codes(RecordValidator(FIELDS, PAGES).check(record)) == [("/P2_has_type", "warning", "concept.free_text")]
        record["P2_has_type"] = {"uri": "https://example.org/voc/x", "unverified": True}
        assert codes(RecordValidator(FIELDS, PAGES).check(record)) == [  # no source for the scheme: cannot be verified
            ("/P2_has_type", "warning", "concept.unverified"),
            ("/P2_has_type", "warning", "binding.outside"),
        ]

    def test_nested_formats_and_options(self):
        record = {
            "title": "t",
            "P43_has_dimension": [2],
            "P4_has_time-span": {"P82_at_some_time_within": "um 1900"},
            "P70_documents@Part": [{}, {"P3_has_note": "ok"}],
            "P91_has_unit": "http://qudt.org/vocab/unit/KM",
        }
        assert codes(RecordValidator(FIELDS, PAGES).check(record)) == [
            ("/P4_has_time-span/P82_at_some_time_within", "violation", "value.format"),
            ("/P70_documents@Part/0/P3_has_note", "violation", "field.missing"),
            ("/P91_has_unit", "violation", "value.option"),
        ]

    def test_number_values_match_literal_options_numerically(
        self,
    ):  # WP-069 review: `sh:in ( 1.0 2 )` on a decimal field
        fields = validated_form(
            [field([EX + "grade"], "number", label={"en": "Grade"}, options=[{"value": "1.0"}, {"value": "2"}])], []
        )
        validator = RecordValidator(fields["fields"], PAGES)
        assert codes(validator.check({"grade": 1})) == [] and codes(validator.check({"grade": 2})) == []
        assert codes(validator.check({"grade": 3})) == [("/grade", "violation", "value.option")]

    @pytest.mark.parametrize("iri", IRIS["valid"])
    def test_good_iris_pass(self, iri):  # WP-070 (Q45)
        record = {
            "title": "t",
            "P43_has_dimension": [1],
            "P2_has_type": {"uri": iri, "label": {"en": "x"}},
            "P70_documents@Obj": {"uri": iri},
            "P67_refers_to": iri,
        }
        assert "value.format" not in [c for _, _, c in codes(RecordValidator(FIELDS, PAGES).check(record))]

    @pytest.mark.parametrize("iri", IRIS["invalid"])
    @pytest.mark.parametrize(
        "record",
        [
            lambda iri: {"P2_has_type": {"uri": iri}},
            lambda iri: {"P2_has_type": {"uri": iri, "unverified": True}},
            lambda iri: {"P70_documents@Obj": {"uri": iri}},
        ],
        ids=["picked", "manual", "reference"],
    )
    def test_bad_concept_and_reference_iris_block(self, iri, record):
        with pytest.raises(Invalid, match="structure") as exc:
            RecordValidator(FIELDS, PAGES).check(record(iri))
        assert exc.value.errors[0].startswith(("/P2_has_type", "/P70_documents@Obj"))

    @pytest.mark.parametrize("iri", [i for i in IRIS["invalid"] if i])  # "" is an empty field, not a bad value
    def test_bad_uri_field_only_warns(self, iri):
        record = {"title": "t", "P43_has_dimension": [1], "P67_refers_to": iri}
        assert codes(RecordValidator(FIELDS, PAGES).check(record)) == [("/P67_refers_to", "violation", "value.format")]


# --- KuR, SHACL export, round trip --------------------------------------------------------------------
@pytest.fixture
def kur(db):
    call_command("seed_ontology", "../fixtures/seeds/kur-ontologie.ttl", slug="kur")
    call_command("seed_profile", "../fixtures/seeds/kur-shapes.ttl", slug="kur-standard")
    return Profile.objects.get(project__slug="kur-standard")


def test_kur_schemas_and_empty_record(kur):
    objekt = first_form(kur)
    pages = {form["class"] for form in kur.class_forms}
    builder = ProfileSchemaBuilder(objekt["fields"], pages, objekt["groups"])
    for schema in (builder.structure(), builder.conformance()):
        Draft202012Validator.check_schema(schema)
    issues = RecordValidator(objekt["fields"], pages).check({})
    expected = builder.conformance()["required"]
    assert sorted(i["path"].lstrip("/") for i in issues) == sorted(expected)
    requirement = {node.key: node.requirement for node in builder.tree.root.ordered()}
    levels = {"mandatory": "violation", "recommended": "warning"}  # WP-046: the seed has all four obligation levels
    assert all(i["level"] == levels[requirement[i["path"].lstrip("/")]] for i in issues)
    assert {i["level"] for i in issues} == {"violation", "warning"}
    assert len(list(Draft202012Validator(builder.conformance()).iter_errors({}))) == len(
        issues
    )  # backend and ajv agree


def test_round_trip_kur(kur):
    assert reimport(kur) == content(kur)


def test_round_trip_small_fixture(ontology):
    project, _ = import_profile(None, GOOD, mode="continued")
    profile = Profile.objects.get(project=project)
    assert reimport(profile) == content(profile)


def test_round_trip_keeps_the_term_class_of_term_fields(ontology):  # WP-158 D1
    project, _ = import_profile(None, GOOD, mode="continued")
    profile = Profile.objects.get(project=project)
    form = first_form(profile)
    term = field([CRM + "P45_consists_of"], "concept", label={"en": "Material"}, target_class=EX + "Material", order=90)
    term["bindings"] = [{"scheme": "https://example.org/voc/scheme"}]
    profile = ProfileService().update(project, [{**form, "fields": form["fields"] + [term]}])
    assert reimport(profile) == content(profile)
    stored = next(f for f in first_form(profile)["fields"] if f["path"][0]["property"] == CRM + "P45_consists_of")
    assert stored["target_class"] == EX + "Material" and "class" not in stored["path"][0]


def test_round_trip_writes_no_word(ontology):  # WP-134; no identifier field since WP-186, no word since WP-188
    project, _ = import_profile(None, GOOD, mode="continued")
    profile = Profile.objects.get(project=project)
    assert reimport(profile) == content(profile)
    written = ShaclProfileWriter(profile).write()
    assert "identifierField" not in written and "cfy:word" not in written


def test_exported_shapes_are_valid_shacl(kur):
    from pyshacl import validate

    shapes = Graph().parse(data=ShaclProfileWriter(kur).write(), format="turtle")
    conforms, _, text = validate(
        Graph(), shacl_graph=shapes, meta_shacl=True
    )  # shapes graph checked against SHACL-SHACL
    assert conforms, text


# --- API ----------------------------------------------------------------------------------------------
class TestApi:
    @pytest.mark.parametrize(
        "actor,slug,expected",
        [("anonymous", "pub", 200), ("anonymous", "priv", 404), ("other", "priv", 404), ("viewer", "priv", 200)],
    )
    def test_permissions(self, world, ontology, actor, slug, expected):
        users, _ = world
        import_profile(users["owner"], slug="pub", mode="continued", visibility="public")
        private, _ = import_profile(users["owner"], slug="priv", mode="continued")
        Membership.objects.create(project=private, user=users["viewer"], role="viewer")
        client = client_for(actor, users)
        for url in (
            f"/api/projects/{slug}/rdf",
            f"/api/projects/{slug}/rdf?format=jsonld",
        ):
            assert client.get(url).status_code == expected

    def test_etag_and_formats(self, world, ontology):
        users, _ = world
        import_profile(users["owner"], slug="pub", mode="continued", visibility="public")
        client = client_for("anonymous", users)
        assert (
            client.get("/api/projects/pub/profile/schema").status_code == 404
        )  # gone, WP-172 D3: records/schema?class=
        shapes = client.get("/api/projects/pub/rdf")
        assert shapes["Content-Type"].startswith("text/turtle") and b"cfy:Profile" in shapes.content
        assert shapes["Content-Disposition"] == 'attachment; filename="pub.shacl.ttl"'
        assert client.get("/api/projects/pub/rdf", HTTP_IF_NONE_MATCH=shapes["ETag"]).status_code == 304
        assert client.get("/api/projects/pub/profile/shapes.ttl").status_code == 404  # one scheme (WP-047 D1)

    def test_released_form_downloads_its_shapes(self, world, ontology):
        """WP-047: a release of a form downloads the shapes of its snapshot, in Turtle and JSON-LD."""
        users, _ = world
        project, _ = import_profile(users["owner"], slug="pub", mode="continued", visibility="public")
        ReleaseService(users["owner"]).create(project, "1")
        client = client_for("anonymous", users)
        response = client.get("/api/projects/pub/releases/1/rdf?format=jsonld")
        assert response["Content-Type"].startswith("application/ld+json")
        assert response["Content-Disposition"] == 'attachment; filename="pub-1.shacl.jsonld"'
        released = Graph().parse(data=response.content, format="json-ld")
        assert set(released.subjects(RDF.type, CFY.Profile)) == {URIRef(UriBuilder().project_uri(project))}
        assert client.get("/api/projects/pub/releases/2/rdf").status_code == 404
        assert client.get("/api/projects/pub/releases/1/rdf?format=xml").status_code == 422
        assert Project.objects.get(slug="pub").kind == "profile"
