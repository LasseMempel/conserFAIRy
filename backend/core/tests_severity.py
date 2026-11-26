"""WP-213: two levels (violation, warning), the same in the stored issues and in the SHACL report; the level follows what is
wrong (ADR-0010, ADR-0017, Q56). Split shapes (cardinality vs value), their import, Q167 (own value of a field with inner steps),
Q169 (nested results), Q170 (number options), Q172 b (URI and term fields with inner steps)."""

import pytest
from pyshacl import validate
from rdflib import RDF, Graph, URIRef
from rdflib.namespace import SH

from core.models import Project
from core.services.exporters.shacl import ShaclProfileWriter
from core.services.importers.shacl import ShaclProfileMapper
from core.services.profiles import ProfileService
from core.services.record_export import RecordExportService
from core.services.records import RecordService
from core.testing.profiles import HEADER, PREFIXES, reimport, validated_form
from core.testing.records import EX, XSD, documentation, field, step

PICKER = {
    "bindings": [{"scheme": "https://example.org/voc/scheme", "roots": [], "select": "any", "allow_manual": True}]
}
SECTION = [step(EX + "part", EX + "Part")]
TEXT = XSD + "string"


@pytest.fixture(autouse=True)
def _offline(no_network):
    """Parsers, exports and pyshacl never fetch (ADR-0018)."""


def reports(doc: Project, user, data: dict) -> tuple[list[str], list[str], bool]:
    """(levels of the stored issues, levels of the SHACL report, the report's `conforms`) for one new record."""
    record = RecordService(doc, user).create(data)
    report = RecordExportService.shacl(RecordExportService(doc).record(record.local_id))
    return sorted(i["level"] for i in record.issues), sorted({r["severity"] for r in report.results}), report.conforms


def one(obligation="optional", kind="text", widget="text", **kw) -> list[dict]:
    return [field([step(EX + "v")], kind, widget, "V", 10, obligation, **kw)]


ROWS = [
    ("mandatory empty", one("mandatory"), {}, ["violation"]),
    ("recommended empty", one("recommended"), {}, ["warning"]),
    ("optional empty", one(), {}, []),
    ("conditional empty", one("conditional"), {}, []),
    ("wrong date", one("recommended", "date", "date", datatype=XSD + "date"), {"v": "2020-02-30"}, ["violation"]),
    ("not an address", one(kind="uri"), {"v": "not a uri"}, ["violation"]),
    (
        "outside the options",
        one(kind="number", widget="select", datatype=XSD + "integer", options=[{"value": "1"}, {"value": "2"}]),
        {"v": 3},
        ["violation"],
    ),
    (
        "free text in a term field",
        one("mandatory", "concept", "picker", **PICKER),
        {"v": {"text": "Rust"}},
        ["warning"],
    ),
]


@pytest.mark.parametrize("fields,data,levels", [row[1:] for row in ROWS], ids=[row[0] for row in ROWS])
def test_each_row_gives_the_same_level_in_both_reports(world, ontology, fields, data, levels):
    users, _ = world
    doc = documentation(users, ontology, fields)
    issues, results, conforms = reports(doc, users["owner"], data)
    assert sorted(set(issues)) == levels and results == levels
    assert conforms == ("violation" not in levels)


def section_fields(obligation: str) -> list[dict]:
    return [
        field(SECTION, "entity", "details", "Part", 10, obligation, nesting="inline", target_class=EX + "Part"),
        field([*SECTION, step(EX + "note")], "text", "text", "Note", 20, "mandatory", datatype=TEXT),
        field([*SECTION, step(EX + "extra")], "text", "text", "Extra", 30, datatype=TEXT),
    ]


@pytest.mark.parametrize("obligation", ["conditional", "optional"])
def test_a_mandatory_field_counts_only_inside_a_filled_section(world, ontology, obligation):
    users, _ = world
    doc = documentation(users, ontology, section_fields(obligation))
    assert reports(doc, users["owner"], {})[:2] == ([], [])
    issues, results, conforms = reports(doc, users["owner"], {"part": {"extra": "x"}})
    assert (issues, results, conforms) == (["violation"], ["violation"], False)


def test_a_section_with_only_warnings_is_a_warning(world, ontology):
    """Q169: pyshacl gives a `sh:node` result the severity of the outer shape; the report takes its inner results'."""
    users, _ = world
    fields = section_fields("optional")[:1] + [
        field([*SECTION, step(EX + "type")], "concept", "picker", "Type", 20, **PICKER)
    ]
    doc = documentation(users, ontology, fields)
    assert reports(doc, users["owner"], {"part": {"type": {"text": "Rust"}}}) == (["warning"], ["warning"], True)


def measure(obligation: str) -> list[dict]:
    """A number with its unit: the value lives in `rdf:value` of the node that holds the unit too (Q167)."""
    return [
        field([step(EX + "size")], "number", "number", "Size", 10, obligation, datatype=XSD + "decimal"),
        field([step(EX + "size"), step(EX + "unit")], "text", "text", "Unit", 20, datatype=TEXT),
    ]


def test_a_number_with_its_unit(world, ontology):
    users, _ = world
    doc = documentation(users, ontology, measure("mandatory"))
    assert reports(doc, users["owner"], {"size": {"@value": 3.5, "unit": "cm"}}) == ([], [], True)
    assert reports(doc, users["owner"], {"size": {"unit": "cm"}})[:2] == (["violation"], ["violation"])
    doc = documentation(users, ontology, measure("recommended"), slug="p2")
    assert reports(doc, users["owner"], {"size": {"unit": "cm"}})[:2] == (["warning"], ["warning"])


def place(obligation: str, kind: str = "uri", widget: str = "text", **kw) -> list[dict]:
    """A URI or term field with inner steps (Q172 b): its address is the node itself, a note hangs off it."""
    return [
        field([step(EX + "site")], kind, widget, "Site", 10, obligation, **kw),
        field([step(EX + "site"), step(EX + "note")], "text", "text", "Note", 20, datatype=TEXT),
    ]


ADDRESS_ROWS = [
    ("optional, no address", "optional", {"site": {"note": "x"}}, []),
    ("mandatory, no address", "mandatory", {"site": {"note": "x"}}, ["violation"]),
    ("recommended, no address", "recommended", {"site": {"note": "x"}}, ["warning"]),
    ("optional, not an address", "optional", {"site": {"@value": "not a uri", "note": "x"}}, ["violation"]),
    ("mandatory, an address", "mandatory", {"site": {"@value": "https://example.org/a", "note": "x"}}, []),
]


@pytest.mark.parametrize("obligation,data,levels", [r[1:] for r in ADDRESS_ROWS], ids=[r[0] for r in ADDRESS_ROWS])
def test_a_uri_field_with_inner_steps_reports_like_the_validator(world, ontology, obligation, data, levels):
    users, _ = world
    issues, results, conforms = reports(documentation(users, ontology, place(obligation)), users["owner"], data)
    assert (sorted(set(issues)), results, conforms) == (levels, levels, "violation" not in levels)


def test_a_term_field_with_inner_steps_has_no_plain_iri_rule(world, ontology):
    g = shapes_of(world, ontology, place("mandatory", "concept", "picker", **PICKER))
    named, values = on_path(g, EX + "site")
    assert len(named) == 1 and not any((v, SH.nodeKind, SH.IRI) in g for v in named + values)
    own = [p for v in values for p in g.objects(v, SH.property) if g.value(p, SH.nodeKind) == SH.IRI]
    assert [(g.value(p, SH.path), g.value(p, SH.severity)) for p in own] == [(RDF.value, SH.Violation)]


TERM_ROWS = [
    ("mandatory, free text", "mandatory", {"site": {"@value": {"text": "Rust"}, "note": "x"}}, ["warning"]),
    ("optional, free text", "optional", {"site": {"@value": {"text": "Rust"}, "note": "x"}}, ["warning"]),
    ("mandatory, no term", "mandatory", {"site": {"note": "x"}}, ["violation"]),
]


@pytest.mark.parametrize("obligation,data,levels", [r[1:] for r in TERM_ROWS], ids=[r[0] for r in TERM_ROWS])
def test_free_text_in_a_term_field_with_inner_steps_is_a_hint(world, ontology, obligation, data, levels):
    """The record writer keeps the free text as the field's node (`rdfs:label`), so the report tells it from no value."""
    users, _ = world
    doc = documentation(users, ontology, place(obligation, "concept", "picker", **PICKER))
    issues, results, _ = reports(doc, users["owner"], data)
    assert (sorted(set(issues)), results) == (levels, levels)


@pytest.mark.parametrize("datatype,option,value", [(XSD + "integer", "1.0", 1.0), (XSD + "decimal", "1.50", 1.5)])
def test_number_options_agree_with_stored_values(world, ontology, datatype, option, value):
    """Q170: options are written in the record values' canonical form, so a stored 1.0 matches the option "1.0" → "1"."""
    users, _ = world
    choice = one(kind="number", widget="select", datatype=datatype, options=[{"value": option}])
    doc = documentation(users, ontology, choice)
    assert reports(doc, users["owner"], {"v": value}) == ([], [], True)


def test_only_free_text_passes_pyshacl_for_violations(world, ontology):
    """Acceptance: every mandatory value present, free text in a term field: warnings only, and pyshacl itself conforms
    (`allow_warnings`) on the exported shapes and data."""
    users, _ = world
    fields = one("mandatory", "concept", "picker", **PICKER) + [
        field([step(EX + "name")], "text", "text", "N", 20, "mandatory")
    ]
    doc = documentation(users, ontology, fields)
    record = RecordService(doc, users["owner"]).create({"v": {"text": "Rust"}, "name": "n"})
    assert [i["level"] for i in record.issues] == ["warning"]
    writer = RecordExportService(doc).record(record.local_id)
    shapes = RecordExportService.targeted(RecordExportService.shapes(writer.profile_release), writer)
    conforms, _, _ = validate(writer.graph, shacl_graph=shapes, inference="none", allow_warnings=True)
    assert conforms


# --- shapes ----------------------------------------------------------------------------------------------------------
def shapes_of(world, ontology, fields: list[dict]) -> Graph:
    users, _ = world
    doc = documentation(users, ontology, fields)
    return Graph().parse(data=ShaclProfileWriter(ProfileService.get(doc.pinned_profile_release.project)).write())


def on_path(g: Graph, prop: str) -> tuple[list, list]:
    """(named shapes, value shapes) on `prop`."""
    shapes = list(g.subjects(SH.path, URIRef(prop)))
    return [s for s in shapes if (s, SH.name, None) in g], [s for s in shapes if (s, SH.name, None) not in g]


@pytest.mark.parametrize(
    "obligation,kind,extra,count_severity,value_severity,constraint",
    [
        ("mandatory", "number", {"datatype": XSD + "decimal"}, SH.Violation, SH.Violation, SH.datatype),
        ("recommended", "date", {"datatype": XSD + "date"}, SH.Warning, SH.Violation, SH.datatype),
        ("optional", "uri", {}, None, SH.Violation, SH.nodeKind),
        ("mandatory", "concept", PICKER, SH.Violation, SH.Warning, SH.nodeKind),
    ],
)
def test_cardinality_and_value_shapes_are_apart(
    world, ontology, obligation, kind, extra, count_severity, value_severity, constraint
):
    widget = {"number": "number", "date": "date", "concept": "picker"}.get(kind, "text")
    g = shapes_of(world, ontology, one(obligation, kind, widget, **extra))
    (named,), (value,) = on_path(g, EX + "v")
    assert g.value(named, SH.severity) == count_severity and (named, SH.minCount, None) in g or count_severity is None
    assert (named, SH.datatype, None) not in g and (named, SH.nodeKind, None) not in g
    assert g.value(value, SH.severity) == value_severity and (value, constraint, None) in g


def test_a_qualified_value_shape_counts_only_its_class(world, ontology):
    fields = [
        field([step(EX + "by", EX + "Person")], "uri", "text", "P", 10, "mandatory"),
        field([step(EX + "by", EX + "Org")], "uri", "text", "O", 20),
    ]
    g = shapes_of(world, ontology, fields)
    _, values = on_path(g, EX + "by")
    classes = set()
    for vs in values:
        qualified = g.value(vs, SH.qualifiedValueShape)
        assert g.value(vs, SH.qualifiedMaxCount).value == 0 and g.value(vs, SH.severity) == SH.Violation
        assert g.value(g.value(qualified, SH["not"]), SH.nodeKind) == SH.IRI
        classes.add(str(g.value(qualified, SH["class"])))
    assert classes == {EX + "Person", EX + "Org"}


def test_the_own_value_of_a_field_with_inner_steps_is_rdf_value(world, ontology):
    g = shapes_of(world, ontology, measure("mandatory"))
    named, values = on_path(g, EX + "size")
    assert len(named) == 1 and (named[0], SH.datatype, None) not in g
    inner = {
        (g.value(p, SH.severity), g.value(p, SH.datatype), g.value(p, SH.minCount))
        for v in values
        for p in g.objects(v, SH.property)
    }
    assert all(g.value(p, SH.path) == RDF.value for v in values for p in g.objects(v, SH.property))
    assert {(s, d, m and m.value) for s, d, m in inner} == {
        (SH.Violation, URIRef(XSD + "decimal"), None),
        (SH.Violation, None, 1),
    }


# --- import ----------------------------------------------------------------------------------------------------------
def test_round_trip_keeps_every_constraint(world, ontology):
    users, _ = world
    fields = [
        *measure("mandatory"),
        *section_fields("conditional"),
        field([step(EX + "by", EX + "Person")], "uri", "text", "P", 40, "mandatory"),
        field([step(EX + "by", EX + "Org")], "concept", "picker", "O", 50, target_class=EX + "Org", **PICKER),
        field([step(EX + "g")], "number", "select", "G", 60, datatype=XSD + "integer", options=[{"value": "1"}]),
        field([step(EX + "term")], "concept", "picker", "T", 70, "recommended", target_class=EX + "Term", **PICKER),
        field([step(EX + "at", EX + "Site")], "uri", "text", "At", 80, "mandatory"),
        field([step(EX + "at", EX + "Site"), step(EX + "note")], "text", "text", "At note", 90, datatype=TEXT),
        field(
            [step(EX + "at", EX + "Room")],
            "concept",
            "picker",
            "Room",
            100,
            "recommended",
            target_class=EX + "Room",
            **PICKER,
        ),
        field([step(EX + "at", EX + "Room"), step(EX + "note")], "text", "text", "Room note", 110, datatype=TEXT),
    ]
    doc = documentation(users, ontology, fields)
    profile = ProfileService.get(doc.pinned_profile_release.project)
    assert (
        reimport(profile)["class_forms"]
        == ProfileService.validate(profile.class_forms, profile.default_class)["class_forms"]
    )
    assert validated_form(fields)["fields"] == profile.default_form["fields"]


VALUE_FIRST = (
    HEADER
    + """
s:DocShape a sh:NodeShape ; sh:targetClass ex:Doc ; sh:property [ sh:path ex:n ; sh:datatype xsd:integer ; sh:in ( 1 2 ) ; sh:severity sh:Violation ] ,
  [ sh:path ex:n ; sh:name "N"@en ; cfy:obligation cfy:optional ; sh:order 10 ] ,
  [ sh:path ex:lost ; sh:datatype xsd:date ] ,
  [ sh:path ex:or ; sh:name "Or"@en ; sh:order 20 ; cfy:obligation cfy:optional ] ,
  [ sh:path ex:or ; sh:or ( [ sh:datatype xsd:date ] [ sh:datatype xsd:string ] ) ] .
"""
)


def test_value_shapes_merge_whatever_their_order():
    """A value shape before its field still gives the field its constraints; one without a field and an unsupported construct
    inside a value shape are reported, never silently dropped."""
    result = ShaclProfileMapper(Graph().parse(data=PREFIXES + VALUE_FIRST, format="turtle")).map()
    fields = {f["label"]["en"]: f for f in result.extra["class_forms"][0]["fields"]}
    assert (fields["N"]["value_kind"], fields["N"]["datatype"]) == ("number", XSD + "integer")
    assert [o["value"] for o in fields["N"]["options"]] == ["1", "2"]
    constructs = sorted(u["construct"] for u in result.report["unsupported"])
    assert constructs == ["property shape without sh:name and without inner steps", "sh:or"]
