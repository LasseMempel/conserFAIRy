"""Shared test data for profiles and records: the record schema fixture fields (WP-024), keys, role tables, pinned projects."""

from core.models import Membership, Project, Release
from core.services.profiles import ProfileService
from core.services.projects import ProjectService
from core.services.releases import ReleaseService
from core.schemas.profiles import one_form
from core.testing.profiles import CRM, EX, XSD, first_form, set_fields


def step(p, cls=None, inv=False):
    return {"property": p, "inverse": inv, **({"class": cls} if cls else {})}


def f(path, kind, widget, label, order, obligation="optional", group="g1", **kw):
    return {
        "path": path,
        "value_kind": kind,
        "widget": widget,
        "label": {"en": label, "de": label + " (de)"},
        "order": order,
        "obligation": obligation,
        "group": group,
        **kw,
    }


fields = [
    f([step(EX + "name")], "text", "text", "Name", 10, "mandatory", description={"en": "The record name"}),
    f([step(EX + "note")], "text", "textarea", "Note", 20),
    f([step(EX + "count")], "number", "number", "Count", 30, datatype=XSD + "integer"),
    f([step(EX + "flag")], "text", "checkbox", "Flag", 40, datatype=XSD + "boolean"),
    f(
        [step(CRM + "P4_has_time-span", CRM + "E52_Time-Span"), step(CRM + "P82_at_some_time_within")],
        "date",
        "date",
        "Date",
        50,
        "recommended",
    ),
    f(
        [step(EX + "unit")],
        "uri",
        "select",
        "Unit",
        60,
        options=[
            {"value": "http://qudt.org/vocab/unit/M", "label": {"en": "metre", "de": "Meter"}},
            {"value": "http://qudt.org/vocab/unit/CentiM"},
        ],
    ),
    f(
        [step(EX + "stage")],
        "text",
        "select",
        "Stage",
        65,
        options=[{"value": v} for v in ("one", "two", "three", "four", "five", "six")],
    ),
    f(
        [step(EX + "grade")],
        "number",
        "number",
        "Grade",
        67,
        datatype=XSD + "integer",
        options=[{"value": "1"}, {"value": "2"}],
    ),
    f([step(EX + "site")], "uri", "text", "Site", 70),
    f([step(CRM + "P94_has_created", inv=True)], "text_or_uri", "text", "Creator", 80, "conditional"),
    f(
        [step(EX + "type")],
        "concept",
        "picker",
        "Type",
        90,
        repeat_at=0,
        bindings=[{"scheme": "https://example.org/voc/scheme", "roots": [], "select": "any", "allow_manual": True}],
    ),
    f(
        [step(CRM + "P70_documents", EX + "Part")],
        "entity",
        "details",
        "Part",
        100,
        "mandatory",
        "g2",
        repeat_at=0,
        target_class=EX + "Part",
    ),
    f(
        [step(CRM + "P70_documents", EX + "Part"), step(EX + "partNote")],
        "text",
        "text",
        "Part note",
        110,
        "optional",
        "g2",
    ),
    f(
        [step(CRM + "P70_documents", EX + "Obj")],
        "entity",
        "details",
        "Object",
        120,
        "optional",
        "g2",
        target_class=EX + "Obj",
    ),
    f(
        [step(EX + "a", EX + "A")],
        "entity",
        "details",
        "Level 1",
        130,
        "optional",
        "g2",
        target_class=EX + "A",
    ),
    f(
        [step(EX + "a", EX + "A"), step(EX + "b", EX + "B")],
        "entity",
        "details",
        "Level 2",
        140,
        "optional",
        "g2",
        target_class=EX + "B",
    ),
    f(
        [step(EX + "a", EX + "A"), step(EX + "b", EX + "B"), step(EX + "c", EX + "C")],
        "entity",
        "details",
        "Level 3",
        150,
        "optional",
        "g2",
        target_class=EX + "C",
    ),
    f(
        [step(EX + "a", EX + "A"), step(EX + "b", EX + "B"), step(EX + "c", EX + "C"), step(EX + "d", EX + "D")],
        "entity",
        "details",
        "Level 4",
        160,
        "optional",
        "g2",
        target_class=EX + "D",
    ),
    f(
        [
            step(EX + "a", EX + "A"),
            step(EX + "b", EX + "B"),
            step(EX + "c", EX + "C"),
            step(EX + "d", EX + "D"),
            step(EX + "deep"),
        ],
        "text",
        "text",
        "Deep value",
        170,
        "optional",
        "g2",
    ),
    f([step(EX + "title")], "text", "text", "Title", 180, "optional", "g2"),
    f([step(EX + "title"), step(EX + "lang")], "text", "text", "Title language", 190, "optional", "g2"),
]
groups = [
    {"id": "g1", "label": {"en": "Basics", "de": "Grundlagen"}, "order": 1},
    {"id": "g2", "label": {"en": "Parts", "de": "Teile"}, "order": 2},
]


OBJ = "https://example.org/onto/Obj"
DOC = EX + "Doc"  # the page of the `GOOD` profile (conftest `setup`) and of `documentation()`
PAGES = frozenset({DOC, OBJ})  # `fields` link to objects, which have a page of their own (WP-227)
OBJ_PAGE = {"class": OBJ, "fields": [], "groups": []}
NAME, PART, OBJECTS = "name", "P70_documents@Part", "P70_documents@Obj"
READERS = [("anonymous", 404), ("other", 404), ("viewer", 200), ("owner", 200)]
WRITERS = [("anonymous", 401), ("other", 404), ("viewer", 403), ("contributor", 403), ("editor", None), ("owner", None)]


def release_without_name(users) -> None:
    """Release 2 of `prof` without the `Name` field: records holding a name no longer fit its structure."""
    prof = Project.objects.get(slug="prof")
    form = first_form(ProfileService.get(prof))
    fields = [f for f in form["fields"] if f["path"][-1]["property"] != "https://example.org/onto/name"]
    set_fields(users["owner"], prof, fields, form["groups"])
    ReleaseService(users["owner"]).create(prof, "2")


def field(path, kind, widget, label, order=10, obligation="optional", **kw) -> dict:
    return {
        key: value for key, value in f(path, kind, widget, label, order, obligation, **kw).items() if key != "group"
    }


def documentation(users, ontology_project, fields, slug="p1", root=DOC) -> Project:
    """A profile project with `fields` on the page of `root` and an empty page of objects (release 1), and a documentation project
    pinned to it; `owner` owns both."""
    owner = users["owner"]
    profile = ProjectService(owner).create({"slug": slug, "kind": "profile", "title": {"en": slug}})
    forms = one_form(root, fields)["class_forms"] + ([OBJ_PAGE] if root != OBJ else [])
    ProfileService(owner).create(profile, Release.objects.filter(project=ontology_project).last(), forms)
    ReleaseService(owner).create(profile, "1")
    doc = ProjectService(owner).create({"slug": f"{slug}-doc", "kind": "documentation", "title": {"en": "d"}})
    ProfileService(owner).pin(doc, slug, "1")
    doc.refresh_from_db()
    return doc


# Two class forms (WP-148, WP-155): an object with a mandatory linked list of interventions, whose back reference is `P31`.
INT = EX + "Intervention"
P31 = CRM + "P31_has_modified"
LIST_KEY, BACK_KEY = "^P31_has_modified", "P31_has_modified"
OBJECT = {
    "class": OBJ,
    "fields": [
        field([step(EX + "name")], "text", "text", "Name", 10),  # the label field (first text field)
        field([step(EX + "identifier")], "text", "text", "Identifier", 20),
        field(
            [step(P31, inv=True)],
            "entity",
            "details",
            "Interventions",
            30,
            "mandatory",
            repeat_at=0,
            target_class=INT,
        ),
    ],
    "groups": [],
}
INTERVENTION = {
    "class": INT,
    "fields": [
        field([step(EX + "name")], "text", "text", "Name", 10, "mandatory"),
        field([step(P31)], "entity", "details", "Object", 20, target_class=OBJ),
    ],
    "groups": [],
}


def things_project(users, ontology_project) -> Project:
    """Profile `forms` (release 1: Object + Intervention) and the private documentation project `things` with every role."""
    owner = users["owner"]
    prof = ProjectService(owner).create({"slug": "forms", "kind": "profile", "title": {"en": "forms"}})
    ProfileService(owner).create(prof, Release.objects.filter(project=ontology_project).last(), [OBJECT, INTERVENTION])
    ReleaseService(owner).create(prof, "1")
    doc = ProjectService(owner).create({"slug": "things", "kind": "documentation", "title": {"en": "things"}})
    for role in ("viewer", "contributor", "editor"):
        Membership.objects.create(project=doc, user=users[role], role=role)
    ProfileService(owner).pin(doc, "forms", "1")
    doc.refresh_from_db()
    return doc
