"""Audit 2026-11: reproducing tests for confirmed defects (docs/audit/2026-11/). Every test is a strict xfail named after its
finding, so `make test` stays green and the fix flips it: remove the marker in the package that fixes the finding."""
import json

import pytest
from rdflib import Graph, Literal

from core.models import Project, Release
from core.services.errors import ServiceError
from core.services.importers.ontology import OntologyImportService
from core.services.importers.rdf import RdfReader
from core.services.profiles import ProfileService
from core.services.projects import ProjectService
from core.services.record_export import RecordExportService
from core.services.records import RecordService
from core.services.releases import ReleaseService
from core.services.resources import ResourceService
from core.testing import call, client_for
from core.tests_profiles import HEADER, import_profile, ontology  # noqa: F401 - pytest fixture
from core.tests_record_fixture import EX, XSD, f, step
from core.tests_records import setup  # noqa: F401 - pytest fixture

RDF_NS = "http://www.w3.org/1999/02/22-rdf-syntax-ns#"


def audit(number: int):
    return pytest.mark.xfail(strict=True, reason=f"AUDIT-{number}")


@pytest.fixture(autouse=True)
def _offline(no_network):
    """Parsers, exports and pyshacl never fetch (ADR-0018)."""


def field(path, kind, widget, label, order=10, obligation="optional", **kw) -> dict:
    return {key: value for key, value in f(path, kind, widget, label, order, obligation, **kw).items() if key != "group"}


def documentation(users, ontology_project, fields, slug="p1", root=EX + "Doc") -> Project:
    """A profile project with `fields` (release 1) and a documentation project pinned to it; `owner` owns both."""
    owner = users["owner"]
    profile = ProjectService(owner).create({"slug": slug, "kind": "profile", "title": {"en": slug}})
    ProfileService(owner).create(profile, Release.objects.filter(project=ontology_project).last(), root, fields, [])
    ReleaseService(owner).create(profile, "1")
    doc = ProjectService(owner).create({"slug": f"{slug}-doc", "kind": "documentation", "title": {"en": "d"}})
    ProfileService(owner).pin(doc, slug, "1")
    doc.refresh_from_db()
    return doc


def reports(doc: Project, user, data: dict):
    """(stored issues of RecordValidator, results of the SHACL report, the RDF writer) for one new record."""
    record = RecordService(doc, user).create(data)
    writer = RecordExportService(doc).record(record.local_id)
    return record.issues, RecordExportService.shacl(writer).results, writer


# --- task 1: record → RDF → SHACL report vs RecordValidator ---------------------------------------------------------
@audit(1)
def test_decimal_number_conforms_in_the_report(world, ontology):  # noqa: F811
    """A filled number field (default datatype xsd:decimal) is a Violation in the in-app report; the downloaded Turtle conforms."""
    users, _ = world
    doc = documentation(users, ontology, [field([step(EX + "n")], "number", "number", "N")])
    issues, results, _ = reports(doc, users["owner"], {"n": 3})
    assert issues == [] and results == []


@audit(2)
@pytest.mark.parametrize("kind,datatype,value", [("date", XSD + "gYear", "1990"), ("text", RDF_NS + "langString", "hallo")])
def test_imported_datatypes_are_exported_with_their_type(world, ontology, kind, datatype, value):  # noqa: F811
    """`ShaclProfileMapper` accepts xsd:gYear and rdf:langString; the writer exports plain strings, so every value is a Violation."""
    users, _ = world
    doc = documentation(users, ontology, [field([step(EX + "v")], kind, "date" if kind == "date" else "text", "V", datatype=datatype)])
    assert reports(doc, users["owner"], {"v": value})[1] == []


@audit(3)
@pytest.mark.parametrize("fields,data", [
    ([field([step(EX + "type", EX + "T")], "concept", "picker", "Type")], {"type": {"uri": "https://example.org/c/1"}}),
    ([field([step(EX + "u", EX + "Unit")], "uri", "text", "U")], {"u": "https://example.org/u"}),
    ([field([step(EX + "by", EX + "Person")], "text_or_uri", "text", "P", 10, "mandatory"),
      field([step(EX + "by", EX + "Org")], "text_or_uri", "text", "O", 20)], {"by@Person": "Jane"}),
    ([field([step(EX + "type", EX + "A")], "concept", "picker", "A", 10, "mandatory"),
      field([step(EX + "type", EX + "B")], "concept", "picker", "B", 20)], {"type@A": {"uri": "https://example.org/c/1"}}),
], ids=["concept", "uri", "qualified-text-or-uri", "qualified-concept"])
def test_values_at_steps_with_a_class_conform(world, ontology, fields, data):  # noqa: F811
    """The shapes demand `sh:class <step class>` but the writer types only sections and references: a filled field is reported as
    violating, a filled mandatory qualified field as missing."""
    users, _ = world
    doc = documentation(users, ontology, fields)
    issues, results, _ = reports(doc, users["owner"], data)
    assert issues == [] and results == []


@audit(4)
def test_inverse_step_with_a_literal_value_is_exportable(world, ontology):  # noqa: F811
    """An inverse step ending in a text field writes the literal as *subject*: invalid RDF; the JSON-LD export drops the value."""
    users, _ = world
    doc = documentation(users, ontology, [field([step(EX + "made", inv=True)], "text", "text", "Maker")])
    writer = reports(doc, users["owner"], {"^made": "Jane"})[2]
    assert not [s for s in writer.graph.subjects() if isinstance(s, Literal)]
    assert len(Graph().parse(data=writer.serialize("jsonld"), format="json-ld")) == len(writer.graph)


@audit(12)
def test_empty_string_in_a_mandatory_field_is_missing_in_both_reports(world, ontology):  # noqa: F811
    """RecordValidator treats "" as missing; the writer exports an empty literal, so SHACL sees a value."""
    users, _ = world
    doc = documentation(users, ontology, [field([step(EX + "name")], "text", "text", "Name", 10, "mandatory")])
    issues, results, _ = reports(doc, users["owner"], {"name": ""})
    assert [i["code"] for i in issues] == ["field.missing"]
    assert [r["pointer"] for r in results] == ["/name"]


@audit(13)
def test_mandatory_field_with_inner_steps_needs_its_own_value(world, ontology):  # noqa: F811
    """`{"title": {}}` (no `@value`): neither RecordValidator nor SHACL reports the mandatory title as missing."""
    users, _ = world
    doc = documentation(users, ontology, [field([step(EX + "title")], "text", "text", "Title", 10, "mandatory"),
                                          field([step(EX + "title"), step(EX + "lang")], "text", "text", "Lang", 20)])
    issues, _, _ = reports(doc, users["owner"], {"title": {}})
    assert [(i["path"], i["code"]) for i in issues] == [("/title", "field.missing")]


@audit(16)
def test_free_text_in_an_optional_concept_field_only_warns(world, ontology):  # noqa: F811
    """ADR-0021: free text only warns. RecordValidator: warning; SHACL report: violation (value constraints of optional fields
    carry no `sh:severity`, so they default to sh:Violation)."""
    users, _ = world
    doc = documentation(users, ontology, [field([step(EX + "type")], "concept", "picker", "Type")])
    issues, results, _ = reports(doc, users["owner"], {"type": {"text": "Korrosion"}})
    assert [i["level"] for i in issues] == ["warning"]
    assert {r["severity"] for r in results} <= {"warning", "info"}


# --- task 1: releases × pinning × records ---------------------------------------------------------------------------
@audit(5)
def test_record_write_racing_a_re_pin_is_checked_against_the_new_release(world, ontology):  # noqa: F811
    """`RecordService` validates against the pin its `Project` instance was loaded with and takes no lock; `pin` does not lock
    either. A write that overlaps a re-pin stores a record that does not fit the pinned structure and blocks every later re-pin."""
    users, _ = world
    doc = documentation(users, ontology, [field([step(EX + "name")], "text", "text", "Name")])
    in_flight = RecordService(Project.objects.get(pk=doc.pk), users["owner"])  # request that started before the re-pin
    profile = Project.objects.get(slug="p1")
    ProfileService(users["owner"]).update(profile, [field([step(EX + "other")], "text", "text", "Other")], [])
    ReleaseService(users["owner"]).create(profile, "2")
    ProfileService(users["owner"]).pin(doc, "p1", "2")
    with pytest.raises(ServiceError):
        in_flight.create({"name": "x"})


@audit(6)
def test_re_pin_to_another_root_class_updates_the_record_type(world, ontology):  # noqa: F811
    """`Resource.type` keeps the old root class: the list filter by class misses the record, the export types it with the new one."""
    users, _ = world
    name = [field([step(EX + "name")], "text", "text", "Name")]
    doc = documentation(users, ontology, name)
    record = RecordService(doc, users["owner"]).create({"name": "x"})
    other = ProjectService(users["owner"]).create({"slug": "p2", "kind": "profile", "title": {"en": "p2"}})
    ProfileService(users["owner"]).create(other, Release.objects.filter(project=ontology).last(), EX + "Part", name, [])
    ReleaseService(users["owner"]).create(other, "1")
    ProfileService(users["owner"]).pin(doc, "p2", "1")
    record.refresh_from_db()
    assert record.type == EX + "Part"


@audit(7)
def test_resources_api_refuses_documentation_projects(setup):  # noqa: F811
    """`POST /resources` stores a `skos:Concept` row in a documentation project: it shows up as a record, is exported as one and
    makes every later (re-)pin fail ("Additional properties are not allowed ('prefLabel' …)")."""
    users, _ = setup
    response = call(client_for("editor", users), "post", "/api/projects/doc/resources",
                    {"type": "skos:Concept", "data": {"prefLabel": {"en": "intruder"}}})
    assert response.status_code in (404, 409, 422)


REUSED = """@prefix owl: <http://www.w3.org/2002/07/owl#> . @prefix dcterms: <http://purl.org/dc/terms/> .
@prefix ex: <https://example.org/r/> .
<https://example.org/r> a owl:Ontology ; dcterms:title "R"@en ; owl:versionInfo "1.0" . ex:A a owl:Class . ex:B a owl:Class ."""


@pytest.fixture
def linked_by_a_stranger(world):
    """`owner` has an unreleased (reused) ontology; `other` links to one of its classes from a private project of their own."""
    users, _ = world
    project, _ = OntologyImportService(users["owner"]).run(REUSED.encode(), "o.ttl", "reused-onto", "reused", visibility="public")
    private = ProjectService(users["other"]).create({"slug": "strangers", "kind": "ontology", "title": {"en": "b"}})
    linking = ResourceService(private, users["other"]).create(
        "owl:Class", None, {"label": {"en": "B"}, "subClassOf": [{"uri": "https://example.org/r/A"}]})
    return users, project, linking


@audit(8)
def test_project_delete_survives_links_from_other_projects(linked_by_a_stranger):
    """`ResourceLink.target` is RESTRICT and `LinkBuilder.resolve_uri` links across projects: `DELETE /projects/{slug}` raises
    RestrictedError (HTTP 500), so any user can make someone else's unreleased project undeletable."""
    users, _, _ = linked_by_a_stranger
    assert client_for("owner", users).delete("/api/projects/reused-onto").status_code in (204, 409)


@audit(8)
def test_resource_delete_does_not_name_resources_of_hidden_projects(linked_by_a_stranger):
    """The 409 of a blocked delete lists the local ids of the referrers, here one of a private project the owner cannot see."""
    users, project, linking = linked_by_a_stranger
    try:
        ResourceService(project, users["owner"]).delete("https://example.org/r/A")
    except ServiceError as exc:
        assert linking.local_id not in (exc.errors or [])


@audit(14)
def test_shapes_etag_changes_with_the_project_metadata(world, ontology):  # noqa: F811
    """The shapes file carries title and license, but its ETag is built from `Project.revision`, which a metadata change does
    not bump: clients keep the stale file (304)."""
    users, _ = world
    import_profile(users["owner"], slug="prof", mode="continued")
    client = client_for("owner", users)
    etag = client.get("/api/projects/prof/profile/shapes.ttl")["ETag"]
    assert call(client, "patch", "/api/projects/prof", {"title": {"en": "Renamed"}}).status_code == 200
    assert client.get("/api/projects/prof/profile/shapes.ttl", HTTP_IF_NONE_MATCH=etag).status_code == 200


# --- task 1: importers on hostile input -----------------------------------------------------------------------------
@audit(9)
def test_deeply_nested_json_ld_is_a_readable_error():
    """`json.loads` raises RecursionError (not ValueError): HTTP 500 instead of 422."""
    with pytest.raises(ServiceError):
        RdfReader().read(b"[" * 100_000 + b"]" * 100_000, "deep.jsonld")


@audit(10)
def test_recursive_sh_in_list_is_a_readable_error(world, ontology):  # noqa: F811
    """rdflib's Collection raises ValueError on `rdf:rest` cycles; `_options` does not catch it: HTTP 500 instead of 422."""
    users, _ = world
    body = HEADER + """@prefix rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .
s:DocShape a sh:NodeShape ; sh:targetClass ex:Doc ;
    sh:property [ sh:path ex:name ; sh:name "N"@en ; sh:nodeKind sh:IRI ; sh:in _:l ] .
_:l rdf:first <http://e/1> ; rdf:rest _:l ."""
    with pytest.raises(ServiceError):
        import_profile(users["owner"], body=body, slug="hp", dry_run=True)


@audit(11)
def test_root_class_must_be_an_iri(world, ontology):  # noqa: F811
    """A literal `sh:targetClass` becomes `Profile.root_class` unchecked; records then get the type `not an iri <>`."""
    users, _ = world
    body = HEADER + 's:DocShape a sh:NodeShape ; sh:targetClass "not an iri <>" ; sh:property [ sh:path ex:name ; sh:name "N"@en ] .'
    with pytest.raises(ServiceError):
        import_profile(users["owner"], body=body, slug="hp", dry_run=True)


def test_json_ld_scoped_remote_contexts_are_rejected():
    """Not a finding (kept as a regression test): remote contexts hidden in term definitions and in `@graph` never reach rdflib."""
    scoped = {"@context": {"t": {"@id": "http://e/t", "@context": "http://evil.example/ctx"}}, "@id": "http://e/x", "t": {"@id": "http://e/y"}}
    nested = {"@graph": [{"@context": ["http://evil.example/c"], "@id": "http://e/x"}]}
    for document in (scoped, nested):
        with pytest.raises(ServiceError):
            RdfReader().read(json.dumps(document).encode(), "a.jsonld")
