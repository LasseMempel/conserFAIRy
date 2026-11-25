"""WP-076: the value helpers shared by validator and RDF writer, and the profile rules that keep both reports in agreement
(`profile.inverse_literal`, number options in canonical form, rdf:langString read as xsd:string)."""

import json

import pytest
from rdflib import Graph

from pydantic import ValidationError

from core.schemas.profiles import ProfileField
from core.services.importers.shacl import ShaclProfileMapper
from core.services.profile_tree import ProfileTree
from core.services.record_values import (
    XSD_BOOLEAN,
    XSD_DATE,
    XSD_DECIMAL,
    XSD_GYEAR,
    XSD_INTEGER,
    XSD_STRING,
    escape_key,
    is_empty,
    is_iso_date,
    is_number,
    lexical,
    number_option,
    pointer,
)
from core.testing import call, client_for
from core.testing.profiles import EX, GOOD, HEADER, import_profile, ttl

DOC_SHAPE = "s:DocShape a sh:NodeShape ; sh:targetClass ex:Doc ;\n"


def mapped(body: str):
    return ShaclProfileMapper(Graph().parse(data=ttl(body), format="turtle")).map()


# --- helpers -----------------------------------------------------------------------------------------------------------
def test_pointer_escapes_tilde_and_slash():
    assert escape_key("a/b~c") == "a~1b~0c"
    assert pointer(["P70_documents@Part", 0, "x/y"]) == "/P70_documents@Part/0/x~1y"


def test_empty_values():
    tree = ProfileTree(
        [
            {"path": [{"property": EX + "title"}], "value_kind": "text"},
            {"path": [{"property": EX + "title"}, {"property": EX + "lang"}], "value_kind": "text"},
            {"path": [{"property": EX + "span"}, {"property": EX + "at"}], "value_kind": "date"},
        ]
    )
    title, span = tree.root.ordered()
    for value in (None, "", [], ["", None], {}):
        assert is_empty(value) and is_empty(value, title)
    assert not is_empty({}, span)  # an intermediate step: a thing whose parts are missing
    assert not is_empty(0) and not is_empty(False) and not is_empty({"@value": "x"}, title) and not is_empty(["", "a"])


def test_iso_dates_and_numbers():
    assert is_iso_date("2026-02-28") and not is_iso_date("2026-02-30") and not is_iso_date("um 1900")
    assert not is_iso_date(20260228)
    assert is_number(1) and is_number(1.5) and not is_number(True) and not is_number("1")


@pytest.mark.parametrize(
    "value,datatype,expected",
    [
        ("Text", None, "Text"),
        ("Text", XSD_STRING, "Text"),
        (3, XSD_STRING, None),
        (True, XSD_BOOLEAN, "true"),
        (False, XSD_BOOLEAN, "false"),
        ("true", XSD_BOOLEAN, None),
        (1, XSD_DECIMAL, "1"),
        (1.0, XSD_DECIMAL, "1"),
        (2.50, XSD_DECIMAL, "2.5"),
        (10, XSD_DECIMAL, "10"),
        (1e-7, XSD_DECIMAL, "0.0000001"),
        (3, XSD_INTEGER, "3"),
        (3.0, XSD_INTEGER, "3"),
        (3.5, XSD_INTEGER, None),
        (True, XSD_INTEGER, None),
        ("2026-01-01", XSD_DATE, "2026-01-01"),
        ("2026-13-01", XSD_DATE, None),
        ("1990", XSD_GYEAR, "1990"),
        ("-0044", XSD_GYEAR, "-0044"),
        ("1990-05", XSD_GYEAR, None),
        ("x", "http://www.w3.org/2001/XMLSchema#dateTime", None),  # nothing to check it with: never typed
    ],
)
def test_lexical_form_per_datatype(value, datatype, expected):
    assert lexical(value, datatype) == expected


@pytest.mark.parametrize(
    "text,datatype,expected",
    [
        ("1.0", XSD_INTEGER, "1"),
        ("+7", XSD_INTEGER, "7"),
        ("1.3", XSD_INTEGER, None),
        ("1,3", XSD_INTEGER, None),
        ("1.30", XSD_DECIMAL, "1.3"),
        (" 2 ", XSD_DECIMAL, "2"),
        (".5", None, "0.5"),
        ("1,3", XSD_DECIMAL, None),
        ("1e3", XSD_DECIMAL, None),
        ("NaN", XSD_DECIMAL, None),
    ],
)
def test_number_options_are_canonical_never_rounded(text, datatype, expected):
    assert number_option(text, datatype) == expected


# --- profile rules -----------------------------------------------------------------------------------------------------
def field(kind: str, inverse: bool = False, **extra) -> dict:
    return {"path": [{"property": EX + "p", "inverse": inverse}], "value_kind": kind, "widget": "text", **extra}


def refusal(data: dict) -> tuple[str, dict]:
    with pytest.raises(ValidationError) as exc:
        ProfileField.model_validate(data)
    error = exc.value.errors()[0]
    return error["type"], error.get("ctx", {})


@pytest.mark.parametrize("kind", ["text", "number", "date"])
def test_inverse_last_step_with_a_literal_is_refused(kind):
    widget = {"text": "text", "number": "number", "date": "date"}[kind]
    assert refusal(field(kind, inverse=True, widget=widget))[0] == "profile.inverse_literal"
    assert ProfileField.model_validate(field("text_or_uri", inverse=True)).path[0].inverse


def test_number_options_are_normalised_on_save():
    whole = ProfileField.model_validate(
        field("number", widget="select", datatype=XSD_INTEGER, options=[{"value": "1.0"}, {"value": "2"}])
    )
    assert [o.value for o in whole.options] == ["1", "2"]
    decimal = ProfileField.model_validate(field("number", widget="select", options=[{"value": "1.30"}]))
    assert [o.value for o in decimal.options] == ["1.3"]
    for bad in ("1.3", "1,3"):
        found = refusal(field("number", widget="select", datatype=XSD_INTEGER, options=[{"value": bad}]))
        assert found == ("profile.option_invalid", {"value": bad})


@pytest.fixture
def owner_client(world, ontology):
    users, _ = world
    import_profile(users["owner"], slug="pub-prof", mode="continued", visibility="public")
    return client_for("owner", users)


@pytest.mark.parametrize(
    "extra,code",
    [
        (
            {"path": [{"property": EX + "made", "inverse": True}], "value_kind": "text", "widget": "text"},
            "profile.inverse_literal",
        ),
        (
            {
                "path": [{"property": EX + "n"}],
                "value_kind": "number",
                "widget": "select",
                "options": [{"value": "1,3"}],
            },
            "profile.option_invalid",
        ),
    ],
)
def test_api_refuses_the_new_profile_rules(owner_client, extra, code):
    body = owner_client.get("/api/projects/pub-prof/profile").json()
    form = body["class_forms"][0]
    forms = [{**form, "fields": form["fields"] + [{"label": {"en": "New"}, "order": 99, **extra}]}]
    response = call(
        owner_client,
        "put",
        "/api/projects/pub-prof/profile",
        {"revision": body["revision"], "class_forms": forms, "default_class": body["default_class"]},
    )
    assert response.status_code == 422 and code in json.dumps(response.json())


def test_api_stores_number_options_in_canonical_form(owner_client):
    body = owner_client.get("/api/projects/pub-prof/profile").json()
    form = body["class_forms"][0]
    grade = {
        "path": [{"property": EX + "grade"}],
        "label": {"en": "Grade"},
        "order": 99,
        "value_kind": "number",
        "datatype": XSD_INTEGER,
        "widget": "select",
        "options": [{"value": "1.0"}],
    }
    forms = [{**form, "fields": form["fields"] + [grade]}]
    payload = {"revision": body["revision"], "class_forms": forms, "default_class": body["default_class"]}
    assert call(owner_client, "put", "/api/projects/pub-prof/profile", payload).status_code == 200
    stored = owner_client.get("/api/projects/pub-prof/profile").json()["class_forms"][0]["fields"]
    assert next(f for f in stored if f["label"] == {"en": "Grade"})["options"] == [{"value": "1", "label": {}}]


# --- SHACL import --------------------------------------------------------------------------------------------------------
def test_import_reports_an_inverse_path_ending_in_a_literal():
    body = (
        HEADER
        + DOC_SHAPE
        + """    sh:property [ sh:path ex:name ; sh:name "Name"@en ; sh:datatype xsd:string ] ;
    sh:property [ sh:path [ sh:inversePath ex:made ] ; sh:name "Maker"@en ; sh:datatype xsd:string ] ."""
    )
    result = mapped(body)
    assert [f["label"]["en"] for f in result.extra["class_forms"][0]["fields"]] == ["Name"]
    assert {"construct": "inverse path ending in a literal value", "location": "^" + "ex:made"} in [
        {**u, "location": u["location"].replace(EX, "ex:")} for u in result.report["unsupported"]
    ]


def test_import_reads_lang_string_as_plain_text():
    """Q152 (D1): no language maps yet (WP-131), so an rdf:langString field becomes xsd:string, counted in the report."""
    body = GOOD.replace(
        'sh:path crm:P3_has_note ; sh:name "Note"@en ; sh:datatype xsd:string',
        'sh:path crm:P3_has_note ; sh:name "Note"@en ; sh:datatype rdf:langString',
    )
    body = "@prefix rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .\n" + body
    result = mapped(body)
    note = next(f for f in result.extra["class_forms"][0]["fields"] if f["label"]["en"] == "Note")
    assert (note["value_kind"], note["datatype"]) == ("text", XSD_STRING)
    assert result.report["notes"] == {"rdf:langString read as plain text (xsd:string)": 1}
    assert result.report["unsupported"] == []
