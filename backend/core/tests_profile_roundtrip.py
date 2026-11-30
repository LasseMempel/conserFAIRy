"""WP-142: a SHACL profile file with several class forms and the relations between them (ADR-0028 § 3, § 10; Q116; WP-227:
where a link is stored follows from the path's direction, no `cfy:nesting`)."""

import json

import pytest
from rdflib import Graph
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
OWNER = field([step(CRM + "P51_has_former_or_current_owner")], "entity", "details", "Owner", 40)
PERSON = {"class": PERSON_CLASS, "fields": [field([step(EX + "name")], "text", "text", "Name")]}


def typed(form: dict, *more: dict) -> dict:
    """The class form with `more` fields and its text fields typed (an untyped text field imports with a note)."""
    fields = [*form["fields"], *more]
    return {**form, "fields": [{**f, "datatype": XSD + "string"} if f["value_kind"] == "text" else f for f in fields]}


def three_forms(users, ontology) -> Profile:
    """Pages person, intervention, object (in this order): the object lists interventions and picks an owner from the persons."""
    owner = users["owner"]
    project = ProjectService(owner).create({"slug": "three", "kind": "profile", "title": {"en": "three"}})
    forms = [typed(PERSON), typed(INTERVENTION), typed(OBJECT, {**OWNER, "target_class": PERSON_CLASS})]
    return ProfileService(owner).create(project, Release.objects.filter(project=ontology).last(), forms)


def shapes(profile: Profile) -> Graph:
    return Graph().parse(data=ShaclProfileWriter(profile).write(), format="turtle")


def codes(body: str) -> list[str]:
    with pytest.raises(Invalid) as exc:
        ShaclProfileMapper(Graph().parse(data=PREFIXES + body, format="turtle")).map()
    return [item.code for item in exc.value.items]


# --- export ------------------------------------------------------------------------------------------------------
def test_export_writes_the_page_order_and_relations_without_modes(world, ontology):
    graph = shapes(three_forms(world[0], ontology))
    profile = next(graph.subjects(CFY.rootShape, None))
    assert (profile, CFY.defaultShape, None) not in graph  # no page comes first (WP-172)
    pages = sorted(graph.objects(profile, CFY.rootShape), key=lambda root: int(graph.value(root, SH.order)))
    assert [str(graph.value(root, SH.targetClass)) for root in pages] == [PERSON_CLASS, INT, OBJ]
    assert (None, CFY.nesting, None) not in graph
    roots = set(graph.objects(profile, CFY.rootShape))
    relations = {
        (str(graph.value(path, SH.inversePath) or path), graph.value(path, SH.inversePath) is not None)
        for ps, path in graph.subject_objects(SH.path)
        if graph.value(ps, SH.node) in roots
    }
    assert relations == {
        (P31, True),  # the object reads its interventions back (stored there) …
        (P31, False),  # … from the intervention's forward field (stored here)
        (CRM + "P51_has_former_or_current_owner", False),
    }


# --- round trip --------------------------------------------------------------------------------------------------
def test_round_trip_keeps_three_class_forms_their_order_and_their_relations(world, ontology):
    profile = three_forms(world[0], ontology)
    assert reimport(profile) == content(profile)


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
    profile = ProfileService(owner).create(project, release, [{"class": EX + "Doc", "fields": fields}])
    assert reimport(profile) == content(profile)


def test_import_dry_run_equals_real_import(world, ontology):
    body = ShaclProfileWriter(three_forms(world[0], ontology)).write().encode()
    service = ProfileImportService(world[0]["owner"])
    _, checked = service.run(body, "p.ttl", "copy", "reused", dry_run=True)
    project, report = service.run(body, "p.ttl", "copy", "reused")
    assert json.dumps(checked, sort_keys=True) == json.dumps(report, sort_keys=True)
    assert report["class_forms"] == 3 and report["relations"] == {"stored_here": 2, "stored_there": 1}
    assert "default_class" not in report
    stored = Profile.objects.get(project=project)
    assert [form["class"] for form in stored.class_forms] == [PERSON_CLASS, INT, OBJ]


# --- refusals ----------------------------------------------------------------------------------------------------
SHAPE = 's:{name} a sh:NodeShape ; sh:targetClass ex:{cls} ; sh:property [ sh:path ex:name ; sh:name "N"@en ; sh:datatype xsd:string ] .\n'


def two_roots(first: str, second: str, extra: str = "") -> str:
    header = HEADER.replace("cfy:rootShape s:DocShape .", "cfy:rootShape s:A, s:B .")
    return header + SHAPE.format(name="A", cls=first) + SHAPE.format(name="B", cls=second) + extra


def test_two_root_shapes_of_one_class_are_refused(db):
    assert "shacl.class_twice" in codes(two_roots("Doc", "Doc"))


def test_page_order_from_sh_order_and_an_old_default_shape_is_ignored(db):
    """WP-172: root shapes in `sh:order`, ties by shape IRI; `cfy:defaultShape` of older files is read without a note."""
    body = two_roots("Doc", "Part", "s:B sh:order 0 .\ns:A sh:order 1 .\n").replace(
        "cfy:rootShape s:A, s:B .", "cfy:rootShape s:A, s:B ; cfy:defaultShape s:A ."
    )
    result = ShaclProfileMapper(Graph().parse(data=PREFIXES + body, format="turtle")).map()
    assert [form["class"] for form in result.extra["class_forms"]] == [EX + "Part", EX + "Doc"]
    unordered = ShaclProfileMapper(Graph().parse(data=PREFIXES + two_roots("Part", "Doc"), format="turtle")).map()
    assert [form["class"] for form in unordered.extra["class_forms"]] == [EX + "Part", EX + "Doc"]  # s:A, s:B
    assert result.report["notes"] == unordered.report["notes"] and result.report["unsupported"] == []
    assert "default_class" not in result.extra


def test_a_linked_list_without_back_reference_is_refused(db):
    linked = 's:A sh:property [ sh:path [ sh:inversePath crm:P31_has_modified ] ; sh:name "L"@en ; sh:class ex:Part ; sh:node s:B ] .'
    assert codes(two_roots("Doc", "Part", extra=linked)) == ["shacl.list_without_back"]


def test_a_root_shape_link_is_a_relation_and_an_old_mode_is_ignored_with_a_note(db):
    """`sh:node` to another root shape links records, the walk never enters it; a `cfy:nesting` of an older file is ignored
    (a forward path stores the link here whatever it says)."""
    linked = 's:A sh:property [ sh:path crm:P70_documents ; sh:name "P"@en ; sh:class ex:Part ; sh:node s:B ; cfy:nesting cfy:list ] .'
    result = ShaclProfileMapper(
        Graph().parse(data=PREFIXES + two_roots("Doc", "Part", extra=linked), format="turtle")
    ).map()
    doc = next(form for form in result.extra["class_forms"] if form["class"] == EX + "Doc")
    relation = next(f for f in doc["fields"] if f.get("value_kind") == "entity")
    assert ("nesting" not in relation, relation["target_class"], relation["path"]) == (
        True,
        EX + "Part",
        [{"property": CRM + "P70_documents"}],
    )
    assert len(doc["fields"]) == 2 and result.report["relations"] == {"stored_here": 1, "stored_there": 0}
    assert result.report["notes"]["cfy:nesting ignored: the path's direction says where a link is stored"] == 1


def test_a_path_through_a_page_is_refused_on_import(world, ontology):
    """A step to a page ends the field: an import cannot store fields of another page as parts (WP-227 D1)."""
    through = (
        "s:A sh:property [ sh:path crm:P70_documents ; sh:class ex:Part ; sh:node [ sh:property [ sh:path ex:name ; "
        'sh:name "Name of the part"@en ; sh:datatype xsd:string ] ] ] .'
    )
    with pytest.raises(Invalid) as exc:
        ProfileImportService(world[0]["owner"]).run(ttl(two_roots("Doc", "Part", through)), "p.ttl", "x", "reused")
    assert [item.code for item in exc.value.items] == ["profile.path_through_page"]


def test_a_single_root_file(db):
    result = ShaclProfileMapper(
        Graph().parse(data=ttl(HEADER + SHAPE.format(name="DocShape", cls="Doc")).decode(), format="turtle")
    ).map()
    assert [form["class"] for form in result.extra["class_forms"]] == [EX + "Doc"] and result.report["class_forms"] == 1


# --- record report -----------------------------------------------------------------------------------------------
def test_a_linked_child_satisfies_the_mandatory_list_in_the_record_report(things):
    users, doc = things
    service = RecordService(Project.objects.get(pk=doc.pk), users["owner"])
    parent = service.create({"identifier": "A"}, OBJ)
    service.create({"name": "cleaning", "P31_has_modified": {"ref": parent.local_id}}, INT)
    report = RecordExportService.shacl(RecordExportService(doc).record(parent.local_id))
    assert "/" + LIST_KEY not in [r["pointer"] for r in report.results]
