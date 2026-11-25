"""Audit 2026-11: reproducing tests for confirmed defects (docs/audit/2026-11/). Every test is a strict xfail named after its
finding, so `make test` stays green and the fix flips it: remove the marker in the package that fixes the finding."""

import json

import pytest
from rdflib import RDF, Graph, Literal, URIRef

from core.models import Project, Release
from core.services.errors import Conflict, ServiceError
from core.services.importers.ontology import OntologyImportService
from core.services.importers.rdf import RdfReader
from core.services.profiles import ProfileService
from core.services.projects import ProjectService
from core.services.record_export import RecordExportService
from core.services.records import RecordService
from core.services.releases import ReleaseService
from core.services.resources import ResourceService
from core.testing import call, client_for
from core.testing.profiles import HEADER, import_profile
from core.schemas.profiles import one_form
from core.testing.profiles import set_fields
from core.testing.records import EX, XSD, step
from core.testing.profiles import REUSED
from core.testing.records import BACK_KEY, INT, LIST_KEY, OBJ, documentation, field


def audit(number: int):
    return pytest.mark.xfail(strict=True, reason=f"AUDIT-{number}")


@pytest.fixture(autouse=True)
def _offline(no_network):
    """Parsers, exports and pyshacl never fetch (ADR-0018)."""


def reports(doc: Project, user, data: dict, class_iri: str | None = None):
    """(stored issues of RecordValidator, results of the SHACL report, the RDF writer) for one new record."""
    record = RecordService(doc, user).create(data, class_iri)
    writer = RecordExportService(doc).record(record.local_id)
    return record.issues, RecordExportService.shacl(writer).results, writer


# --- task 1: record → RDF → SHACL report vs RecordValidator ---------------------------------------------------------
def test_decimal_number_conforms_in_the_report(world, ontology):
    """A filled number field (default datatype xsd:decimal) conforms in the in-app report (AUDIT-1, fixed in WP-161)."""
    users, _ = world
    doc = documentation(users, ontology, [field([step(EX + "n")], "number", "number", "N")])
    issues, results, _ = reports(doc, users["owner"], {"n": 3})
    assert issues == [] and results == []


@pytest.mark.parametrize("value,conforms", [("1990", True), ("-0044", True), ("1990-05", False)])
def test_imported_datatypes_are_exported_with_their_type(world, ontology, value, conforms):
    """AUDIT-2: a gYear value is written as `xsd:gYear`; one that is not a year is plain text in both reports (rdf:langString is
    read as xsd:string on import: `tests_record_values.py`)."""
    users, _ = world
    doc = documentation(users, ontology, [field([step(EX + "v")], "date", "date", "V", datatype=XSD + "gYear")])
    issues, results, _ = reports(doc, users["owner"], {"v": value})
    assert (issues == [], results == []) == (conforms, conforms)


@pytest.mark.parametrize(
    "fields,data",
    [
        (
            [field([step(EX + "type", EX + "T")], "concept", "picker", "Type")],
            {"type": {"uri": "https://example.org/c/1"}},
        ),
        ([field([step(EX + "u", EX + "Unit")], "uri", "text", "U")], {"u": "https://example.org/u"}),
        (
            [
                field([step(EX + "by", EX + "Person")], "text_or_uri", "text", "P", 10, "mandatory"),
                field([step(EX + "by", EX + "Org")], "text_or_uri", "text", "O", 20),
            ],
            {"by@Person": "Jane"},
        ),
        (
            [
                field([step(EX + "type", EX + "A")], "concept", "picker", "A", 10, "mandatory"),
                field([step(EX + "type", EX + "B")], "concept", "picker", "B", 20),
            ],
            {"type@A": {"uri": "https://example.org/c/1"}},
        ),
    ],
    ids=["concept", "uri", "qualified-text-or-uri", "qualified-concept"],
)
def test_values_at_steps_with_a_class_conform(world, ontology, fields, data):
    """AUDIT-3: the shapes demand `sh:class <step class>`, so the writer types every value node with it (a filled field used to be
    reported as violating, a filled mandatory qualified field as missing)."""
    users, _ = world
    doc = documentation(users, ontology, fields)
    issues, results, _ = reports(doc, users["owner"], data)
    assert issues == [] and results == []


def test_inverse_step_with_a_literal_value_is_refused(world, ontology):
    """AUDIT-4: an inverse step ending in a text field would write the literal as *subject* (invalid RDF): the form refuses it
    (`profile.inverse_literal`); a text-or-URI field writes a node and stays exportable."""
    users, _ = world
    with pytest.raises(ServiceError) as exc:
        documentation(users, ontology, [field([step(EX + "made", inv=True)], "text", "text", "Maker")])
    assert [item.code for item in exc.value.items] == ["profile.inverse_literal"]
    doc = documentation(
        users, ontology, [field([step(EX + "made", inv=True)], "text_or_uri", "text", "Maker")], slug="p2"
    )
    writer = reports(doc, users["owner"], {"^made": "Jane"})[2]
    assert not [s for s in writer.graph.subjects() if isinstance(s, Literal)]
    assert len(Graph().parse(data=writer.serialize("jsonld"), format="json-ld")) == len(writer.graph)


def test_empty_string_in_a_mandatory_field_is_missing_in_both_reports(world, ontology):
    """AUDIT-12: RecordValidator treats "" as missing, and the writer skips it, so SHACL reports it missing too."""
    users, _ = world
    doc = documentation(users, ontology, [field([step(EX + "name")], "text", "text", "Name", 10, "mandatory")])
    issues, results, _ = reports(doc, users["owner"], {"name": ""})
    assert [i["code"] for i in issues] == ["field.missing"]
    assert [r["pointer"] for r in results] == ["/name"]


def test_mandatory_field_with_inner_steps_needs_its_own_value(world, ontology):
    """AUDIT-13: `{"title": {}}` and `{"title": {"lang": …}}` (no `@value`): the mandatory title is missing; the empty object is
    skipped by the writer, so SHACL reports it too."""
    users, _ = world
    doc = documentation(
        users,
        ontology,
        [
            field([step(EX + "title")], "text", "text", "Title", 10, "mandatory"),
            field([step(EX + "title"), step(EX + "lang")], "text", "text", "Lang", 20),
        ],
    )
    issues, results, _ = reports(doc, users["owner"], {"title": {}})
    assert [(i["path"], i["code"]) for i in issues] == [("/title", "field.missing")]
    assert [r["pointer"] for r in results] == ["/title"]
    issues, _, _ = reports(doc, users["owner"], {"title": {"lang": "de"}})
    assert [(i["path"], i["code"]) for i in issues] == [("/title", "field.missing")]


@pytest.mark.parametrize("datatype,option,value", [(XSD + "integer", "1.0", 1), (XSD + "decimal", "1.30", 1.3)])
def test_number_options_match_in_both_reports(world, ontology, datatype, option, value):
    """AUDIT-25: number options are stored in their canonical form ("1.0" → "1", "1.30" → "1.3"), so the value allowed by the
    validator is in the `sh:in` list too."""
    users, _ = world
    choice = field([step(EX + "g")], "number", "select", "G", datatype=datatype, options=[{"value": option}])
    doc = documentation(users, ontology, [choice])
    issues, results, _ = reports(doc, users["owner"], {"g": value})
    assert issues == [] and results == []


@audit(16)
def test_free_text_in_an_optional_concept_field_only_warns(world, ontology):
    """ADR-0021: free text only warns. RecordValidator: warning; SHACL report: violation (value constraints of optional fields
    carry no `sh:severity`, so they default to sh:Violation)."""
    users, _ = world
    doc = documentation(users, ontology, [field([step(EX + "type")], "concept", "picker", "Type")])
    issues, results, _ = reports(doc, users["owner"], {"type": {"text": "Korrosion"}})
    assert [i["level"] for i in issues] == ["warning"]
    assert {r["severity"] for r in results} <= {"warning", "info"}


def test_reference_to_another_record_conforms_in_both_reports(things):
    """WP-148 (check 12): a *pick existing* `{ref}` is the record's URI, typed with its class; no issue and no SHACL result."""
    users, doc = things
    obj = RecordService(doc, users["owner"]).create({"identifier": "A"})
    issues, results, writer = reports(doc, users["owner"], {"name": "Cleaning", BACK_KEY: {"ref": obj.local_id}}, INT)
    assert issues == [] and results == []
    assert (writer.record_uri(obj.local_id), RDF.type, URIRef(OBJ)) in writer.graph


def test_links_elsewhere_and_same_as_conform_in_both_reports(things):
    """WP-139/WP-140 (check 12, review 2026-11-17): a reference `{uri, label}` and the `sameAs`/`seeAlso` lists (no field, no
    shape) give no stored issue and no SHACL result; the stored name is never written."""
    users, doc = things
    elsewhere = "https://example.org/elsewhere/object/X1"
    data = {
        "name": "Cleaning",
        BACK_KEY: {"uri": elsewhere, "label": {"en": "Stored name"}},
        "sameAs": [{"uri": elsewhere, "label": {"en": "Stored name"}}],
        "seeAlso": [{"uri": "https://example.org/page"}],
    }
    issues, results, writer = reports(doc, users["owner"], data, INT)
    assert issues == [] and results == []
    assert not any(isinstance(o, Literal) and str(o) == "Stored name" for o in writer.graph.objects())


def test_mandatory_linked_list_is_missing_in_both_reports(things):
    """WP-155 (check 12): a mandatory linked list without children is a stored warning on the parent and, since WP-142 writes
    the list's property shape (Q116), a SHACL result too."""
    users, doc = things
    issues, results, _ = reports(doc, users["owner"], {"identifier": "A"})
    assert [(i["path"], i["code"]) for i in issues] == [("/" + LIST_KEY.replace("/", "~1"), "field.missing")]
    assert [r["pointer"] for r in results] == ["/" + LIST_KEY]


# --- task 1: releases × pinning × records ---------------------------------------------------------------------------
def test_record_write_racing_a_re_pin_is_checked_against_the_new_release(world, ontology):
    """`RecordService` validates against the pin its `Project` instance was loaded with and takes no lock; `pin` does not lock
    either. A write that overlaps a re-pin stores a record that does not fit the pinned structure and blocks every later re-pin."""
    users, _ = world
    doc = documentation(users, ontology, [field([step(EX + "name")], "text", "text", "Name")])
    in_flight = RecordService(Project.objects.get(pk=doc.pk), users["owner"])  # request that started before the re-pin
    profile = Project.objects.get(slug="p1")
    set_fields(users["owner"], profile, [field([step(EX + "other")], "text", "text", "Other")])
    ReleaseService(users["owner"]).create(profile, "2")
    ProfileService(users["owner"]).pin(doc, "p1", "2")
    with pytest.raises(ServiceError):
        in_flight.create({"name": "x"})


def test_re_pin_to_a_release_without_the_record_class_is_refused(world, ontology):
    """`Resource.type` kept the old default class after a re-pin (Q57). Since WP-148 each record is checked against the class form of
    its type: a release without that class form does not fit, and the record keeps its type."""
    users, _ = world
    name = [field([step(EX + "name")], "text", "text", "Name")]
    doc = documentation(users, ontology, name)
    record = RecordService(doc, users["owner"]).create({"name": "x"})
    other = ProjectService(users["owner"]).create({"slug": "p2", "kind": "profile", "title": {"en": "p2"}})
    ProfileService(users["owner"]).create(
        other, Release.objects.filter(project=ontology).last(), **one_form(EX + "Part", name)
    )
    ReleaseService(users["owner"]).create(other, "1")
    with pytest.raises(Conflict) as exc:
        ProfileService(users["owner"]).pin(doc, "p2", "1")
    assert exc.value.code == "record.not_fitting" and record.local_id in exc.value.errors[0]
    record.refresh_from_db()
    assert record.type == EX + "Doc"


def test_resources_api_refuses_documentation_projects(setup):
    """`POST /resources` stores a `skos:Concept` row in a documentation project: it shows up as a record, is exported as one and
    makes every later (re-)pin fail ("Additional properties are not allowed ('prefLabel' …)")."""
    users, _ = setup
    response = call(
        client_for("editor", users),
        "post",
        "/api/projects/doc/resources",
        {"type": "skos:Concept", "data": {"prefLabel": {"en": "intruder"}}},
    )
    assert response.status_code in (404, 409, 422)


@pytest.fixture
def linked_by_a_stranger(world):
    """`owner` has an unreleased (reused) ontology; `other` links to one of its classes from a private project of their own."""
    users, _ = world
    project, _ = OntologyImportService(users["owner"]).run(
        REUSED.encode(), "o.ttl", "reused-onto", "reused", visibility="public"
    )
    private = ProjectService(users["other"]).create({"slug": "strangers", "kind": "ontology", "title": {"en": "b"}})
    linking = ResourceService(private, users["other"]).create(
        "owl:Class", None, {"label": {"en": "B"}, "subClassOf": [{"uri": "https://example.org/r/A"}]}
    )
    return users, project, linking


def test_project_delete_survives_links_from_other_projects(linked_by_a_stranger):
    """`ResourceLink.target` is RESTRICT and `LinkBuilder.resolve_uri` links across projects: `DELETE /projects/{slug}` raises
    RestrictedError (HTTP 500), so any user can make someone else's unreleased project undeletable."""
    users, _, _ = linked_by_a_stranger
    assert client_for("owner", users).delete("/api/projects/reused-onto").status_code in (204, 409)


def test_resource_delete_does_not_name_resources_of_hidden_projects(linked_by_a_stranger):
    """The 409 of a blocked delete lists the local ids of the referrers, here one of a private project the owner cannot see."""
    users, project, linking = linked_by_a_stranger
    try:
        ResourceService(project, users["owner"]).delete("https://example.org/r/A")
    except ServiceError as exc:
        assert linking.local_id not in (exc.errors or [])


@audit(14)
def test_shapes_etag_changes_with_the_project_metadata(world, ontology):
    """The shapes file carries title and license, but its ETag is built from `Project.revision`, which a metadata change does
    not bump: clients keep the stale file (304)."""
    users, _ = world
    import_profile(users["owner"], slug="prof", mode="continued")
    client = client_for("owner", users)
    etag = client.get("/api/projects/prof/profile/shapes.ttl")["ETag"]
    assert call(client, "patch", "/api/projects/prof", {"title": {"en": "Renamed"}}).status_code == 200
    assert client.get("/api/projects/prof/profile/shapes.ttl", HTTP_IF_NONE_MATCH=etag).status_code == 200


# --- task 1: importers on hostile input -----------------------------------------------------------------------------
def test_deeply_nested_json_ld_is_a_readable_error():
    """`json.loads` raises RecursionError (not ValueError); WP-077 turns it into the unreadable-file 422."""
    with pytest.raises(ServiceError):
        RdfReader().read(b"[" * 100_000 + b"]" * 100_000, "deep.jsonld")


def test_recursive_sh_in_list_is_a_readable_error(world, ontology):
    """rdflib's Collection raises ValueError on `rdf:rest` cycles; WP-077: an import error, not HTTP 500."""
    users, _ = world
    body = (
        HEADER
        + """@prefix rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .
s:DocShape a sh:NodeShape ; sh:targetClass ex:Doc ;
    sh:property [ sh:path ex:name ; sh:name "N"@en ; sh:nodeKind sh:IRI ; sh:in _:l ] .
_:l rdf:first <http://e/1> ; rdf:rest _:l ."""
    )
    with pytest.raises(ServiceError):
        import_profile(users["owner"], body=body, slug="hp", dry_run=True)


def test_root_class_must_be_an_iri(world, ontology):
    """A literal `sh:targetClass` used to become the profile class unchecked (WP-077: refused in dry run and import)."""
    users, _ = world
    body = (
        HEADER
        + 's:DocShape a sh:NodeShape ; sh:targetClass "not an iri <>" ; sh:property [ sh:path ex:name ; sh:name "N"@en ] .'
    )
    for dry_run in (True, False):
        with pytest.raises(ServiceError):
            import_profile(users["owner"], body=body, slug="hp", dry_run=dry_run)


def test_json_ld_scoped_remote_contexts_are_rejected():
    """Not a finding (kept as a regression test): remote contexts hidden in term definitions and in `@graph` never reach rdflib."""
    scoped = {
        "@context": {"t": {"@id": "http://e/t", "@context": "http://evil.example/ctx"}},
        "@id": "http://e/x",
        "t": {"@id": "http://e/y"},
    }
    nested = {"@graph": [{"@context": ["http://evil.example/c"], "@id": "http://e/x"}]}
    for document in (scoped, nested):
        with pytest.raises(ServiceError):
            RdfReader().read(json.dumps(document).encode(), "a.jsonld")
