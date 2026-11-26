"""WP-142: a SHACL profile file with several class forms and their relation modes (ADR-0028 § 3, § 10; Q116)."""

import json

import pytest
from rdflib import Graph, URIRef
from rdflib.namespace import SH

from core.models import Profile, Project, Release
from core.services.errors import Invalid
from core.services.exporters.shacl import ShaclProfileWriter
from core.services.importers.shacl import ShaclProfileMapper
from core.services.importers.shacl_fields import CFY
from core.services.profiles import ProfileService
from core.services.projects import ProjectService
from core.services.record_export import RecordExportService
from core.services.records import RecordService
from core.testing.profiles import CRM, EX, HEADER, PREFIXES, XSD, content, reimport, ttl
from core.testing.records import INT, INTERVENTION, LIST_KEY, OBJ, OBJECT, P31, field, step
from core.services.importers.profile import ProfileImportService

PERSON_CLASS = EX + "Person"
OWNER = field([step(CRM + "P51_has_former_or_current_owner")], "entity", "details", "Owner", 40, nesting="reference")
PERSON = {"class": PERSON_CLASS, "fields": [field([step(EX + "name")], "text", "text", "Name")]}


def typed(form: dict, *more: dict) -> dict:
    """The class form with `more` fields and its text fields typed (an untyped text field imports with a note)."""
    fields = [*form["fields"], *more]
    return {**form, "fields": [{**f, "datatype": XSD + "string"} if f["value_kind"] == "text" else f for f in fields]}


def three_forms(users, ontology) -> Profile:
    """Object (default) with interventions as a linked list and an owner picked from the person records."""
    owner = users["owner"]
    project = ProjectService(owner).create({"slug": "three", "kind": "profile", "title": {"en": "three"}})
    forms = [typed(PERSON), typed(INTERVENTION), typed(OBJECT, {**OWNER, "target_class": PERSON_CLASS})]
    return ProfileService(owner).create(project, Release.objects.filter(project=ontology).last(), forms, OBJ)


def by_class(data: dict) -> dict:
    return {**data, "class_forms": sorted(data["class_forms"], key=lambda form: form["class"])}


def shapes(profile: Profile) -> Graph:
    return Graph().parse(data=ShaclProfileWriter(profile).write(), format="turtle")


def codes(body: str) -> list[str]:
    with pytest.raises(Invalid) as exc:
        ShaclProfileMapper(Graph().parse(data=PREFIXES + body, format="turtle")).map()
    return [item.code for item in exc.value.items]


# --- export ------------------------------------------------------------------------------------------------------
def test_export_names_the_default_and_the_relation_modes(world, ontology):
    graph = shapes(three_forms(world[0], ontology))
    profile = next(graph.subjects(CFY.rootShape, None))
    assert graph.value(graph.value(profile, CFY.defaultShape), SH.targetClass) == URIRef(OBJ)
    paths = {ps: graph.value(ps, SH.path) for ps in graph.subjects(CFY.nesting, None)}
    modes = {
        (str(graph.value(path, SH.inversePath) or path), str(graph.value(ps, CFY.nesting)))
        for ps, path in paths.items()
    }
    assert modes == {
        (P31, str(CFY["list"])),  # the parent's linked list (inverse path) …
        (P31, str(CFY["reference"])),  # … and the child's back reference
        (CRM + "P51_has_former_or_current_owner", str(CFY["reference"])),
    }
    roots = set(graph.objects(profile, CFY.rootShape))
    assert {graph.value(ps, SH.node) for ps in graph.subjects(CFY.nesting, None)} <= roots


# --- round trip --------------------------------------------------------------------------------------------------
def test_round_trip_keeps_three_class_forms_and_their_modes(world, ontology):
    profile = three_forms(world[0], ontology)
    assert by_class(reimport(profile)) == by_class(content(profile))


def test_round_trip_keeps_qualified_intermediate_steps(world, ontology):
    """Two intermediate steps on one property, told apart by class: their inner steps sit in `sh:qualifiedValueShape`, and
    the import must not take them for value shapes (review of WP-213)."""
    owner = world[0]["owner"]
    project = ProjectService(owner).create({"slug": "parts", "kind": "profile", "title": {"en": "parts"}})
    part = CRM + "P46_is_composed_of"
    fields = [
        field([step(part, EX + "A"), step(EX + "name")], "text", "text", "A name", 10, datatype=XSD + "string"),
        field([step(part, EX + "B"), step(EX + "title")], "text", "text", "B title", 20, datatype=XSD + "string"),
    ]
    release = Release.objects.filter(project=ontology).last()
    profile = ProfileService(owner).create(project, release, [{"class": EX + "Doc", "fields": fields}], EX + "Doc")
    assert reimport(profile) == content(profile)


def test_import_dry_run_equals_real_import(world, ontology):
    body = ShaclProfileWriter(three_forms(world[0], ontology)).write().encode()
    service = ProfileImportService(world[0]["owner"])
    _, checked = service.run(body, "p.ttl", "copy", "reused", dry_run=True)
    project, report = service.run(body, "p.ttl", "copy", "reused")
    assert json.dumps(checked, sort_keys=True) == json.dumps(report, sort_keys=True)
    assert report["class_forms"] == 3 and report["relations"] == {"list": 1, "reference": 2}
    assert report["default_class"] == OBJ
    stored = Profile.objects.get(project=project)
    assert stored.default_class == OBJ and {form["class"] for form in stored.class_forms} == {OBJ, INT, PERSON_CLASS}


# --- refusals ----------------------------------------------------------------------------------------------------
SHAPE = 's:{name} a sh:NodeShape ; sh:targetClass ex:{cls} ; sh:property [ sh:path ex:name ; sh:name "N"@en ; sh:datatype xsd:string ] .\n'


def two_roots(first: str, second: str, default: bool = True, extra: str = "") -> str:
    header = HEADER.replace(
        "cfy:rootShape s:DocShape .", "cfy:rootShape s:A, s:B" + (" ; cfy:defaultShape s:A ." if default else " .")
    )
    return header + SHAPE.format(name="A", cls=first) + SHAPE.format(name="B", cls=second) + extra


def test_two_root_shapes_of_one_class_are_refused(db):
    assert "shacl.class_twice" in codes(two_roots("Doc", "Doc"))


def test_several_root_shapes_need_a_default(db):
    assert "shacl.default_missing" in codes(two_roots("Doc", "Part", default=False))


def test_a_linked_list_without_back_reference_is_refused(db):
    linked = 's:A sh:property [ sh:path [ sh:inversePath crm:P31_has_modified ] ; sh:name "L"@en ; sh:class ex:Part ; sh:node s:B ; cfy:nesting cfy:list ] .'
    assert codes(two_roots("Doc", "Part", extra=linked)) == ["shacl.list_without_back"]


def test_a_root_shape_link_without_mode_is_pick_existing(db):
    """D2: `sh:node` to another root shape without `cfy:nesting` picks an existing record; the walk never enters it."""
    linked = 's:A sh:property [ sh:path crm:P70_documents ; sh:name "P"@en ; sh:class ex:Part ; sh:node s:B ] .'
    result = ShaclProfileMapper(
        Graph().parse(data=PREFIXES + two_roots("Doc", "Part", extra=linked), format="turtle")
    ).map()
    doc = next(form for form in result.extra["class_forms"] if form["class"] == EX + "Doc")
    relation = next(f for f in doc["fields"] if f.get("value_kind") == "entity")
    assert (relation["nesting"], relation["target_class"]) == ("reference", EX + "Part")
    assert len(doc["fields"]) == 2 and result.extra["default_class"] == EX + "Doc"


def test_a_single_root_file_needs_no_default(db):
    result = ShaclProfileMapper(
        Graph().parse(data=ttl(HEADER + SHAPE.format(name="DocShape", cls="Doc")).decode(), format="turtle")
    ).map()
    assert result.extra["default_class"] == EX + "Doc" and result.report["class_forms"] == 1


# --- record report -----------------------------------------------------------------------------------------------
def test_a_linked_child_satisfies_the_mandatory_list_in_the_record_report(things):
    users, doc = things
    service = RecordService(Project.objects.get(pk=doc.pk), users["owner"])
    parent = service.create({"identifier": "A"}, OBJ)
    service.create({"name": "cleaning", "P31_has_modified": {"ref": parent.local_id}}, INT)
    report = RecordExportService.shacl(RecordExportService(doc).record(parent.local_id))
    assert "/" + LIST_KEY not in [r["pointer"] for r in report.results]
