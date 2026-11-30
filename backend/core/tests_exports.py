"""Record export and SHACL report (WP-025): RDF per value kind and step type, round trips, pyshacl reports, release exports, permissions."""

from decimal import Decimal

import pytest
from django.core.management import call_command
from pyshacl import validate
from rdflib import RDF, RDFS, BNode, Graph, Literal, URIRef
from rdflib.namespace import SH, XSD
from rdflib.compare import isomorphic

from core.models import Membership, Project, Release, Resource
from core.schemas.profiles import one_form, option_values
from core.services.exporters.records import CRM, RecordRdfWriter, _literal
from core.services.exporters.shacl import ShaclProfileWriter
from core.services.importers.shacl import ShaclProfileMapper
from core.services.profile_tree import HERE, THERE, ProfileTree, TreeNode, relation
from core.services.profile_tree import PART as PART_KIND
from core.services.profiles import ProfileService
from core.services.projects import ProjectService
from core.services.record_export import RecordExportService
from core.services.records import RecordService
from core.services.releases import ReleaseService
from core.testing import client_for
from core.testing.profiles import validated_form
from core.testing.records import (
    OBJ_PAGE,
    BACK_KEY,
    DOC,
    EX,
    INT,
    INTERVENTION,
    NAME,
    OBJ,
    OBJECT,
    P31,
    PART,
    documentation,
    field,
    step,
)
from core.testing.records import fields as FIXTURE_FIELDS, groups as FIXTURE_GROUPS

P70, P94, P82 = CRM.P70_documents, CRM.P94_has_created, CRM["P82_at_some_time_within"]


@pytest.fixture(autouse=True)
def _offline(no_network):
    """Exports and pyshacl never fetch (ADR-0018)."""


def fixture_writer(db) -> RecordRdfWriter:
    """A writer over the frontend fixture profile (every construct), without database rows for the profile."""
    project = Project.objects.create(slug="fixture-doc", kind="documentation", title={"en": "d"})
    content = validated_form(FIXTURE_FIELDS, FIXTURE_GROUPS)
    release = Release(
        project=project,
        version="x",
        snapshot={
            "profile": {
                "class_forms": one_form(EX + "Doc", content["fields"], content["groups"])["class_forms"] + [OBJ_PAGE],
                "ontology": {"project": "none", "version": "1"},
            }
        },
    )
    return RecordRdfWriter(project, release)


def one(graph: Graph, s=None, p=None, o=None):
    found = list(graph.triples((s, p, o)))
    assert len(found) == 1, found
    return found[0]


class TestWriter:
    DATA = {
        "name": "Record 1",
        "count": 3,
        "flag": True,
        "P4_has_time-span": {"P82_at_some_time_within": "2026-01-02"},
        "unit": "http://qudt.org/vocab/unit/M",
        "site": "not a uri",
        "^P94_has_created": "Jane Doe",
        "type": [{"uri": "https://example.org/voc/1", "label": {"de": "Eins"}}, {"text": "Korrosion", "lang": "de"}],
        "P70_documents@Part": [{"partNote": "a"}, {"partNote": "b"}],
        "P70_documents@Obj": {"identifier": "X878732"},
        "a": {"b": {"c": {"d": {"deep": "deep"}}}},
        "title": {"@value": "T", "lang": "de"},
    }

    def test_value_kinds_and_steps(self, db):
        writer = fixture_writer(db)
        g = writer.graph
        record = writer.add("rec-1", self.DATA, DOC)
        assert (record, RDF.type, URIRef(EX + "Doc")) in g
        assert (record, URIRef(EX + "name"), Literal("Record 1")) in g
        assert (record, URIRef(EX + "count"), Literal(3, datatype=XSD.integer)) in g
        assert (record, URIRef(EX + "flag"), Literal(True)) in g
        span = one(g, record, CRM["P4_has_time-span"])[2]
        assert (span, RDF.type, CRM["E52_Time-Span"]) in g and (
            span,
            P82,
            Literal("2026-01-02", datatype=XSD.date),
        ) in g
        assert (record, URIRef(EX + "unit"), URIRef("http://qudt.org/vocab/unit/M")) in g
        assert (record, URIRef(EX + "site"), Literal("not a uri")) in g  # dirty value stays exportable as text
        creator = one(g, None, P94, record)[0]  # inverse step: written in its direction
        name = one(g, creator, CRM.P1_is_identified_by)[2]
        assert (name, RDF.type, CRM.E41_Appellation) in g and (
            name,
            CRM.P190_has_symbolic_content,
            Literal("Jane Doe"),
        ) in g
        concept = URIRef("https://example.org/voc/1")
        assert (record, URIRef(EX + "type"), concept) in g and (concept, RDFS.label, Literal("Eins", lang="de")) in g
        free = [o for o in g.objects(record, URIRef(EX + "type")) if isinstance(o, BNode)]
        assert len(free) == 1 and (free[0], RDFS.label, Literal("Korrosion", lang="de")) in g  # ADR-0021: no dummy URI
        parts = list(g.objects(record, P70))
        typed = [p for p in parts if (p, RDF.type, URIRef(EX + "Part")) in g]
        assert len(typed) == 2 and {str(g.value(p, URIRef(EX + "partNote"))) for p in typed} == {"a", "b"}
        obj = next(p for p in parts if (p, RDF.type, URIRef(EX + "Obj")) in g)
        identifier = one(g, obj, CRM.P1_is_identified_by)[2]
        assert (identifier, RDF.type, CRM.E42_Identifier) in g
        assert (identifier, CRM.P190_has_symbolic_content, Literal("X878732")) in g
        title = one(g, record, URIRef(EX + "title"))[2]
        assert (title, RDF.value, Literal("T")) in g and (title, URIRef(EX + "lang"), Literal("de")) in g
        assert len(list(g.triples((None, URIRef(EX + "deep"), Literal("deep"))))) == 1

    def test_a_list_range_types_free_text_by_its_first_class(self, db):
        project = Project.objects.create(slug="onto-x", kind="ontology", title={"en": "o"})
        Release.objects.create(
            project=project,
            version="1",
            snapshot={
                "resources": [
                    {"local_id": EX + "either", "data": {"range": [{"uri": EX + "Part"}, {"uri": EX + "Obj"}]}},
                    {"local_id": EX + "none", "data": {}},
                ]
            },
        )
        assert RecordRdfWriter._ranges({"project": "onto-x", "version": "1"}) == {EX + "either": EX + "Part"}

    def test_dirty_dates_and_reference_iris(self, db):
        writer = fixture_writer(db)
        record = writer.add(
            "rec-2",
            {
                "P4_has_time-span": {"P82_at_some_time_within": "1990er"},
                "P70_documents@Obj": {"uri": "https://example.org/objects/1"},
            },
            DOC,
        )
        span = writer.graph.value(record, CRM["P4_has_time-span"])
        assert writer.graph.value(span, P82) == Literal("1990er")
        target = URIRef("https://example.org/objects/1")
        assert (record, P70, target) in writer.graph and (target, RDF.type, URIRef(EX + "Obj")) in writer.graph

    def test_invalid_iris_stay_exportable(self, db):
        """Stored values that are no valid IRI (`format: uri` is only an annotation) never break the Turtle export (review WP-025)."""
        writer = fixture_writer(db)
        bad = "http://a b/>"
        record = writer.add(
            "rec-3",
            {
                "unit": bad,
                "^P94_has_created": bad,
                "type": [{"uri": bad, "label": {"de": "X"}}],
                "P70_documents@Obj": {"uri": bad},
            },
            DOC,
        )
        other = writer.add("rec-4", {"P70_documents@Obj": {"ref": "not a record id"}}, DOC)
        writer.header([record, other])
        parsed = Graph().parse(data=writer.serialize("ttl"), format="turtle")
        assert len(parsed) == len(writer.graph)
        g = writer.graph
        assert (record, URIRef(EX + "unit"), Literal(bad)) in g
        concept = g.value(record, URIRef(EX + "type"))
        assert isinstance(concept, BNode) and (concept, RDFS.label, Literal(bad)) in g
        for subject, text in ((record, bad), (other, "not a record id")):
            target = next(o for o in g.objects(subject, P70))
            assert isinstance(target, BNode) and (target, RDF.type, URIRef(EX + "Obj")) in g
            assert g.value(g.value(target, CRM.P1_is_identified_by), CRM.P190_has_symbolic_content) == Literal(text)

    @pytest.mark.parametrize("fmt,parser", [("ttl", "turtle"), ("jsonld", "json-ld")])
    def test_round_trip(self, db, fmt, parser):
        writer = fixture_writer(db)
        writer.header([writer.add("rec-1", self.DATA, DOC)])
        parsed = Graph().parse(data=writer.serialize(fmt), format=parser)
        assert len(parsed) == len(writer.graph) and isomorphic(parsed, writer.graph)


# --- SHACL ---------------------------------------------------------------------------------------------
def test_numbers_are_typed_by_their_field():  # WP-161: an int in a decimal field was an ill-typed decimal for pyshacl
    decimal, integer = str(XSD.decimal), str(XSD.integer)
    assert _literal(38, decimal) == Literal("38", datatype=XSD.decimal) and not _literal(38, decimal).ill_typed
    assert _literal(2.5, decimal).value == Decimal("2.5")
    assert _literal(3, integer) == Literal(3, datatype=XSD.integer)
    assert _literal(2.5, integer) == Literal("2.5")  # does not fit: plain text, the validator warns (WP-076)


EVERY_DATATYPE = [  # WP-076: one top-level field of every datatype the import accepts (rdf:langString is read as xsd:string)
    (field([step(EX + "plain")], "text", "text", "Plain"), "Text"),
    (field([step(EX + "s")], "text", "text", "S", datatype=str(XSD.string)), "Text"),
    (field([step(EX + "b")], "text", "checkbox", "B", datatype=str(XSD.boolean)), False),
    (field([step(EX + "d")], "number", "number", "D"), 1.0),
    (field([step(EX + "i")], "number", "number", "I", datatype=str(XSD.integer)), 3),
    (field([step(EX + "day")], "date", "date", "Day"), "2026-01-01"),
    (field([step(EX + "year")], "date", "date", "Year", datatype=str(XSD.gYear)), "1990"),
]


def test_one_field_of_every_datatype_conforms_in_both_reports(world, ontology):
    users, _ = world
    doc = documentation(users, ontology, [dict(f, order=i) for i, (f, _) in enumerate(EVERY_DATATYPE)])
    data = {f["path"][0]["property"].rsplit("/", 1)[1]: value for f, value in EVERY_DATATYPE}
    record = RecordService(doc, users["owner"]).create(data, DOC)
    writer = RecordExportService(doc).record(record.local_id)
    assert record.issues == [] and RecordExportService.shacl(writer).results == []
    typed = {o.datatype for o in writer.graph.objects() if isinstance(o, Literal)}
    assert {XSD.boolean, XSD.decimal, XSD.integer, XSD.date, XSD.gYear} <= typed


def test_shacl_report_maps_violations_to_fields(setup):
    users, doc = setup
    empty = RecordService(doc, users["editor"]).create({}, DOC)
    report = RecordExportService.shacl(RecordExportService(doc).record(empty.local_id))
    assert not report.conforms
    assert {(r["record"], r["pointer"], r["severity"]) for r in report.results} == {
        (empty.local_id, f"/{NAME}", "violation"),
        (empty.local_id, f"/{PART}", "violation"),
    }
    filled = RecordService(doc, users["editor"]).create({NAME: "x", PART: {"P3_has_note": ["n"]}}, DOC)
    assert RecordExportService.shacl(RecordExportService(doc).record(filled.local_id)).conforms


def fill(node: TreeNode) -> dict:
    """A value for every field of the tree (sections and repeats included) that fits the shapes."""
    value: dict = {}
    for child in node.ordered():
        f = child.field
        if child.children or child.section:
            entry = fill(child)
            if f and not child.section:
                entry["@value"] = sample(f)
        else:
            entry = sample(f)
        value[child.key] = [entry] if child.repeat else entry
    return value


def sample(f: dict):
    kind = f["value_kind"]
    if f.get("options"):
        return option_values(f)[0]
    if f.get("datatype", "").endswith("#boolean"):
        return False  # "Nein" is a value, exported as false (WP-069)
    if kind == "number":
        return 1
    if kind == "date":
        return "1990" if f.get("datatype", "").endswith("#gYear") else "2026-01-01"
    if kind == "uri":
        return "https://example.org/x"
    if kind == "text_or_uri":
        return "Jane Doe"  # a name: a typed node (AUDIT-3)
    if kind == "concept":
        return {"uri": "https://example.org/concept", "label": {"de": "Begriff"}}
    if kind == "entity":
        return {"uri": "https://example.org/thing"}
    return "Text"


def test_fully_filled_kur_record_conforms_and_empty_one_lists_mandatory_fields(world):
    users, _ = world
    call_command("seed_ontology", "../fixtures/seeds/kur-ontologie.ttl", slug="kur")
    call_command("seed_profile", "../fixtures/seeds/kur-shapes.ttl", slug="kur-standard")
    doc = Project.objects.create(slug="kur-doc", kind="documentation", title={"en": "d"})
    Membership.objects.create(project=doc, user=users["owner"], role="owner")
    ProfileService(users["owner"]).pin(doc, "kur-standard", "0.4")
    doc.refresh_from_db()
    records = RecordService(doc, users["owner"])
    forms = doc.pinned_profile_release.snapshot["profile"]["class_forms"]
    # one full record per page (WP-161); each record a link stored there reads then links back, so the lists are filled
    pages = {form["class"] for form in forms}
    trees = {form["class"]: ProfileTree(form["fields"], pages) for form in forms}
    full = {cls: records.create(fill(tree.root), cls) for cls, tree in trees.items()}
    for cls, tree in trees.items():
        for f in tree.lists.values():
            child = Resource.objects.get(pk=full[f["target_class"]].pk)
            back = next(
                c
                for c in trees[f["target_class"]].root.ordered()
                if c.relation == HERE
                and c.field["target_class"] == cls
                and c.step["property"] == f["path"][0]["property"]
            )
            ref = {"ref": full[cls].local_id}
            records.update(child.local_id, {**child.data, back.key: [ref] if back.repeat else ref}, child.updated_at)
    pests = URIRef("https://www.w3id.org/conservation/terms/ontology/biologischerBefall")
    exported = []
    for form in forms:
        writer = RecordExportService(doc).record(full[form["class"]].local_id)
        report = RecordExportService.shacl(writer)
        assert report.conforms, (form["class"], report.results[:5])
        external = Graph().parse(data=writer.serialize("ttl"), format="turtle")  # what an external validator reads
        shapes = RecordExportService.targeted(RecordExportService.shapes(writer.profile_release), writer)
        assert validate(external, shacl_graph=shapes, inference="none", allow_warnings=True)[0], form["class"]
        exported += list(writer.graph.objects(None, pests))
    assert exported == [Literal(False)]  # "Nein" is exported, not left out (WP-069)
    tree = trees[forms[0]["class"]]
    empty = records.create({}, forms[0]["class"])
    results = RecordExportService.shacl(RecordExportService(doc).record(empty.local_id)).results
    mandatory = {f"/{c.key}" for c in tree.root.ordered() + tree.list_root.ordered() if c.requirement == "mandatory"}
    assert {r["pointer"] for r in results if r["severity"] == "violation"} == mandatory
    assert {r["severity"] for r in results} == {"violation", "warning"}  # recommended fields: sh:Warning


# A linked list and a section on the same property (Q161): both qualified, so a complete record conforms.
COND = EX + "Cond"
PAIR_SECTION = [
    field(
        [step(P31, COND, inv=True)],
        "entity",
        "details",
        "Condition",
        40,
        "mandatory",
        target_class=COND,
    ),
    field([step(P31, COND, inv=True), step(EX + "note")], "text", "text", "Note", 50, "mandatory"),
]


@pytest.fixture
def pair(world, ontology):
    users = world[0]
    owner = users["owner"]
    prof = ProjectService(owner).create({"slug": "pair", "kind": "profile", "title": {"en": "pair"}})
    obj = {**OBJECT, "fields": OBJECT["fields"] + PAIR_SECTION}
    ProfileService(owner).create(prof, Release.objects.filter(project=ontology).last(), [obj, INTERVENTION])
    ReleaseService(owner).create(prof, "1")
    doc = ProjectService(owner).create({"slug": "pair-doc", "kind": "documentation", "title": {"en": "d"}})
    ProfileService(owner).pin(doc, "pair", "1")
    doc.refresh_from_db()
    return owner, prof, doc


def test_list_and_section_on_one_property_are_qualified_and_a_full_record_conforms(pair):
    owner, prof, doc = pair
    shapes = Graph().parse(data=ShaclProfileWriter(ProfileService.get(prof)).write(), format="turtle")
    qualified = {shapes.value(v, SH["class"]) for v in shapes.objects(None, SH.qualifiedValueShape)}
    assert qualified == {URIRef(COND), URIRef(INT)}
    records = RecordService(doc, owner)
    thing = records.create({"name": "Vase", "^P31_has_modified@Cond": {"note": "dry"}}, OBJ)
    records.create({"name": "Cleaning", BACK_KEY: {"ref": thing.local_id}}, INT)
    report = RecordExportService.shacl(RecordExportService(doc).record(thing.local_id))
    assert report.conforms, report.results


def test_list_and_section_on_one_property_survive_a_shacl_round_trip(pair):
    _, prof, _ = pair
    shapes = Graph().parse(data=ShaclProfileWriter(ProfileService.get(prof)).write(), format="turtle")
    result = ShaclProfileMapper(shapes).map()  # text fields without datatype give a note, so not `reimport`
    assert result.report["unsupported"] == []
    forms = {f["class"]: f for f in result.extra["class_forms"]}
    pages = set(forms)
    kinds = sorted(relation(f, pages) or "" for f in forms[OBJ]["fields"] if f["path"][0]["property"] == P31)
    assert kinds == ["", PART_KIND, THERE]


# --- releases and API ------------------------------------------------------------------------------------
def test_release_export_is_the_snapshot(setup):
    users, doc = setup
    records = RecordService(doc, users["editor"])
    record = records.create({NAME: "released"}, DOC)
    ReleaseService(users["owner"]).create(doc, "1")
    records.update(record.local_id, {NAME: "changed later"}, record.updated_at)
    released = RecordExportService(doc).release("1").graph
    assert (None, None, Literal("released")) in released and (None, None, Literal("changed later")) not in released
    assert Release.objects.get(project=doc, version="1").snapshot["pinned_profile"] == {
        "project": "prof",
        "version": "0.1",
    }


def test_release_without_pinned_profile_is_refused(setup):
    users, _ = setup
    unpinned = Project.objects.create(slug="unpinned", kind="documentation", title={"en": "x"})
    ReleaseService(users["superuser"]).create(unpinned, "1")
    with pytest.raises(Exception) as exc:
        RecordExportService(unpinned).release("1")
    assert getattr(exc.value, "status", None) == 409


READERS = [("anonymous", 404), ("other", 404), ("viewer", 200), ("owner", 200)]


@pytest.mark.parametrize("actor,expected", READERS)
def test_api_permissions(setup, actor, expected):
    users, doc = setup
    record = RecordService(doc, users["editor"]).create({NAME: "x"}, DOC)
    ReleaseService(users["owner"]).create(doc, "1")
    client = client_for(actor, users)
    for url in (
        f"/api/projects/doc/records/{record.local_id}/rdf",
        "/api/projects/doc/rdf?format=jsonld",
        "/api/projects/doc/releases/1/rdf",
        f"/api/projects/doc/records/{record.local_id}/shacl",
        "/api/projects/doc/shacl",
    ):
        assert client.get(url).status_code == expected, url


def test_api_downloads_and_report(setup):
    users, doc = setup
    record = RecordService(doc, users["editor"]).create({}, DOC)
    client = client_for("viewer", users)
    response = client.get(f"/api/projects/doc/records/{record.local_id}/rdf")
    assert response["Content-Type"].startswith("text/turtle")
    assert response["Content-Disposition"] == f'attachment; filename="doc-{record.local_id.replace("/", "-")}.ttl"'
    all_records = client.get("/api/projects/doc/rdf?format=jsonld")
    assert all_records["Content-Type"].startswith("application/ld+json")
    assert all_records["Content-Disposition"] == 'attachment; filename="doc.records.jsonld"'
    body = client.get("/api/projects/doc/shacl").json()
    assert body["conforms"] is False and {r["pointer"] for r in body["results"]} == {f"/{NAME}", f"/{PART}"}
    raw = client.get("/api/projects/doc/shacl?format=ttl")
    assert raw["Content-Type"].startswith("text/turtle") and "ValidationReport" in raw.content.decode()
    ReleaseService(users["owner"]).create(doc, "1")
    released = client.get("/api/projects/doc/releases/1/rdf")
    assert released["Content-Disposition"] == 'attachment; filename="doc-1.records.ttl"'
    assert client.get("/api/projects/doc/rdf?format=xml").json()["params"] == {"kind": "documentation", "format": "xml"}
    for old in (
        "/api/projects/doc/export",
        "/api/projects/doc/releases/1/export",
    ):  # one scheme, no aliases (WP-047 D1)
        assert client.get(old).status_code == 404
