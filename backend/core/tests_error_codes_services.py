"""WP-113, ADR-0027: every service error has a code; one parametrised code test per converted service and schema validator."""

import ast
import random
from pathlib import Path

import pytest
from pydantic import TypeAdapter, ValidationError

from core.models import Project, Resource
from core.schemas.profiles import ClassForm, ProfileContent, one_form
from core.schemas.projects import Namespace, Slug
from core.services.errors import ServiceError
from core.services.identifiers import NotationGenerator
from core.services.profiles import ProfileService
from core.services.projects import MembershipService, ProjectService
from core.services.record_export import RecordExportService
from core.services.records import RecordService
from core.services.releases import ReleaseService
from core.services.sources.service import VocabularySourceService
from core.testing import ORCID
from core.testing.records import NAME, release_without_name

SERVICES = Path(__file__).resolve().parent / "services"
ERRORS = {"ServiceError", "NotFound", "Forbidden", "Conflict", "Invalid", "TooLarge", "TooManyRequests"}


C = "https://e.org/C"


def uncoded_raises() -> list[str]:
    """`raise <ServiceError subclass>(…)` without `code=` anywhere in core/services/ (importers included)."""
    found = []
    for path in sorted(SERVICES.rglob("*.py")):
        for node in ast.walk(ast.parse(path.read_text())):
            call = node.exc if isinstance(node, ast.Raise) else None
            name = getattr(getattr(call, "func", None), "id", None) or getattr(
                getattr(call, "func", None), "attr", None
            )
            if isinstance(call, ast.Call) and name in ERRORS and not any(k.arg == "code" for k in call.keywords):
                found.append(f"{path.relative_to(SERVICES)}:{node.lineno}")
    return found


def test_every_service_error_has_a_code():
    assert uncoded_raises() == []


class _Everything(set):
    """Reserves every notation."""

    def __contains__(self, item):
        return True


ALL = _Everything()


def code_of(run) -> ServiceError:
    with pytest.raises(ServiceError) as exc:
        run()
    return exc.value


def new_project(**fields) -> Project:
    return Project.objects.create(slug="codes", kind="vocabulary", title={"en": "x"}, **fields)


def released(owner, slug="public-vocab") -> Project:
    project = Project.objects.get(slug=slug)
    ReleaseService(owner).create(project, "1")
    return project


# --- projects, members, releases ------------------------------------------------------------------
@pytest.mark.parametrize(
    "case,code",
    [
        (lambda u: ProjectService(u["other"]).get("private-vocab"), "project.not_found"),
        (lambda u: ProjectService(u["viewer"]).delete("private-vocab"), "project.forbidden"),
        (
            lambda u: ProjectService(u["owner"]).create(
                {"slug": "public-vocab", "kind": "vocabulary", "title": {"en": "x"}}
            ),
            "project.slug_taken",
        ),
        (lambda u: ProjectService(u["owner"]).update("private-vocab", {"slug": "public-vocab"}), "project.slug_taken"),
        (
            lambda u: released(u["owner"]) and ProjectService(u["owner"]).update("public-vocab", {"slug": "renamed"}),
            "project.slug_fixed",
        ),
        (
            lambda u: (
                released(u["owner"])
                and ProjectService(u["owner"]).update("public-vocab", {"namespace": "https://e.org/v/"})
            ),
            "project.uri_fixed",
        ),
        (
            lambda u: (
                Resource.objects.create(
                    project=Project.objects.get(slug="public-vocab"), type="skos:Concept", local_id="ABCDEF", data={}
                )
                and ProjectService(u["owner"]).update("public-vocab", {"namespace": "https://e.org/v/"})
            ),
            "project.namespace_fixed",
        ),
        (lambda u: released(u["owner"]) and ProjectService(u["owner"]).delete("public-vocab"), "project.released"),
        (lambda u: MembershipService(u["owner"]).add("private-vocab", ORCID["viewer"], "editor"), "member.exists"),
        (lambda u: MembershipService(u["owner"]).remove("private-vocab", ORCID["owner"]), "member.last_owner"),
        (lambda u: MembershipService(u["owner"]).remove("private-vocab", ORCID["newbie"]), "member.not_found"),
        (
            lambda u: MembershipService(u["owner"]).add("private-vocab", "0000-0000-0000-9999", "editor"),
            "member.unknown_orcid",
        ),
        (
            lambda u: ReleaseService(u["owner"]).create(Project.objects.get(slug="public-vocab"), "Version 1"),
            "release.version_invalid",
        ),
        (
            lambda u: (
                released(u["owner"])
                and ReleaseService(u["owner"]).create(Project.objects.get(slug="public-vocab"), "1")
            ),
            "release.version_exists",
        ),
        (lambda u: ReleaseService.get(Project.objects.get(slug="public-vocab"), "9"), "release.not_found"),
        (lambda u: ReleaseService(u["owner"]).create(new_project(status="staging"), "1"), "release.staging"),
        (lambda u: ReleaseService(u["owner"]).create(new_project(origin="frozen"), "1"), "release.frozen"),
        (lambda u: VocabularySourceService(u["owner"]).get(999999), "source.not_found"),
        (lambda u: NotationGenerator.validate("abc"), "resource.notation_invalid"),
        (
            lambda u: NotationGenerator(random.Random(1)).generate(
                Project.objects.get(slug="public-vocab"), reserved=ALL
            ),
            "resource.notation_exhausted",
        ),
    ],
)
def test_project_member_release_codes(world, case, code):
    users, _ = world
    assert code_of(lambda: case(users)).code == code


def test_version_errors_belong_to_the_version_field(world):
    users, _ = world
    project = released(users["owner"])
    invalid = code_of(lambda: ReleaseService(users["owner"]).create(project, "Version 1"))
    taken = code_of(lambda: ReleaseService(users["owner"]).create(project, "1"))
    assert (invalid.field, invalid.params) == ("version", {"version": "Version 1"})
    assert (taken.field, taken.params) == ("version", {"version": "1"})


def test_notation_rule_names_the_code(world):
    item = code_of(lambda: NotationGenerator.validate("abc")).items[0]
    assert (item.code, item.params["notation"], item.params["length"]) == ("resource.notation_rule", "abc", 6)
    assert item.text.startswith("notation: 'abc' must be 6 characters")


# --- profiles and records ------------------------------------------------------------------------
def unpinned():
    return Project.objects.create(slug="unpinned", kind="documentation", title={"en": "x"})


@pytest.mark.parametrize(
    "case,code",
    [
        (lambda u, doc: RecordService(doc, u["editor"]).get("nope"), "record.not_found"),
        (lambda u, doc: RecordService(doc, u["editor"]).update("nope", {}, doc.updated_at), "record.not_found"),
        (lambda u, doc: RecordService(Project.objects.get(slug="prof"), u["owner"]), "record.not_documentation"),
        (lambda u, doc: RecordService(unpinned(), u["owner"]).create({}), "record.no_pin"),
        (lambda u, doc: RecordService(doc, u["editor"]).create({NAME: 42}), "record.structure"),
        (lambda u, doc: RecordService(doc, u["editor"]).create({NAME: "bad\x00"}), "record.invalid"),
        (lambda u, doc: ProfileService.get(doc), "profile.not_profile"),
        (lambda u, doc: ProfileService.validate(**one_form(C, [], [{"id": "a"}, {"id": "a"}])), "profile.invalid"),
        (
            lambda u, doc: ProfileService(u["owner"]).update(
                Project.objects.get(slug="prof"), **one_form(C, []), revision=-1
            ),
            "profile.stale",
        ),
        (
            lambda u, doc: ProfileService(u["owner"]).pin(Project.objects.get(slug="prof"), "prof", "0.1"),
            "profile.pin_documentation_only",
        ),
        (
            lambda u, doc: ProfileService(u["owner"]).create(doc, doc.pinned_profile_release, **one_form(C, [])),
            "profile.not_profile",
        ),
        (lambda u, doc: RecordExportService(doc, u["owner"]).release("9"), "release.not_found"),
    ],
)
def test_profile_and_record_codes(setup, case, code):
    users, doc = setup
    doc.refresh_from_db()
    assert code_of(lambda: case(users, doc)).code == code


def test_stale_and_frozen_keep_their_bodies(setup):
    users, doc = setup
    records = RecordService(doc, users["editor"])
    record = records.create({})
    loaded = record.updated_at
    records.update(record.local_id, {NAME: "first"}, loaded)
    stale = code_of(lambda: records.update(record.local_id, {NAME: "second"}, loaded))
    assert stale.code == "record.stale" and stale.body()["current"]["data"] == {NAME: "first"}
    prof = Project.objects.get(slug="prof")
    profile_stale = code_of(lambda: ProfileService(users["owner"]).update(prof, **one_form(C, []), revision=-1))
    assert "current" in profile_stale.body() and profile_stale.body()["code"] == "profile.stale"
    Project.objects.filter(pk=prof.pk).update(origin="frozen")
    assert (
        code_of(lambda: ProfileService(users["owner"]).update(Project.objects.get(pk=prof.pk), **one_form(C, []))).code
        == "profile.frozen"
    )


def test_records_that_do_not_fit_are_named(setup):
    users, doc = setup
    RecordService(doc, users["editor"]).create({NAME: "Keeps a name"})
    release_without_name(users)
    error = code_of(lambda: ProfileService(users["owner"]).pin(doc, "prof", "2"))
    assert error.code == "record.not_fitting" and "report" in error.body()
    assert [(i.code, i.params) for i in error.items] == [("record.does_not_fit", {"label": "Keeps a name"})]


def test_control_characters_in_a_record_keep_their_code(setup):
    users, doc = setup
    item = code_of(lambda: RecordService(doc, users["editor"]).create({NAME: "bad\x00"})).items[0]
    assert (item.code, item.params["field"]) == ("text.control_characters", f"/{NAME}")


def test_released_records_and_ontology_versions(setup):
    users, doc = setup
    record = RecordService(doc, users["editor"]).create({})
    ReleaseService(users["owner"]).create(doc, "1")
    doc.refresh_from_db()
    assert code_of(lambda: RecordService(doc, users["editor"]).delete(record.local_id)).code == "record.released"
    prof = Project.objects.get(slug="prof")
    current = ProfileService.get(prof).ontology_release.version
    error = code_of(lambda: ProfileService(users["owner"]).use_ontology_release(prof, current, prof.revision))
    assert (error.code, error.field) == ("profile.ontology_not_newer", "version")


# --- schema validators ---------------------------------------------------------------------------
def validator_codes(adapter, value) -> list[str]:
    with pytest.raises(ValidationError) as exc:
        adapter.validate_python(value)
    return [e["type"] for e in exc.value.errors()]


FIELD = {"path": [{"property": "https://e.org/p"}], "label": {"en": "P"}, "value_kind": "text", "widget": "text"}


@pytest.mark.parametrize(
    "adapter,value,code",
    [
        (TypeAdapter(Slug), "a", "project.slug_invalid"),
        (TypeAdapter(Slug), "admin", "project.slug_reserved"),
        (TypeAdapter(Namespace), "https://own.org/v", "project.namespace_end"),
        (
            TypeAdapter(ClassForm),
            {"class": C, "word": "w", "fields": [], "groups": [{"id": "a"}, {"id": "a"}]},
            "profile.group_ids_twice",
        ),
        (TypeAdapter(ClassForm), {"class": C, "word": "w", "fields": [FIELD, FIELD]}, "profile.paths_twice"),
        (
            TypeAdapter(ClassForm),
            {"class": C, "word": "w", "fields": [{**FIELD, "group": "g"}]},
            "profile.unknown_groups",
        ),
        (TypeAdapter(ClassForm), {"class": C, "word": "w", "fields": [{**FIELD, "repeat_at": 3}]}, "profile.repeat_at"),
        (
            TypeAdapter(ClassForm),
            {"class": C, "word": "w", "fields": [{**FIELD, "value_kind": "entity", "widget": "details"}]},
            "profile.entity_nesting",
        ),
        (
            TypeAdapter(ClassForm),
            {"class": C, "word": "w", "fields": [{**FIELD, "nesting": "inline"}]},
            "profile.nesting_not_entity",
        ),
        (
            TypeAdapter(ClassForm),
            {"class": C, "word": "w", "fields": [{**FIELD, "widget": "picker"}]},
            "profile.widget",
        ),
        (TypeAdapter(ClassForm), {"class": C, "word": "A b"}, "profile.word_invalid"),
        (TypeAdapter(ClassForm), {"class": C}, "profile.word_missing"),
        (TypeAdapter(ClassForm), {"class": C, "word": ""}, "profile.word_missing"),
        (TypeAdapter(ClassForm), {"class": C, "word": "new"}, "profile.word_reserved"),
        (
            TypeAdapter(ClassForm),
            {"class": C, "word": "w", "identifier_field": "p"},
            "profile.identifier_field_unknown",
        ),
        (
            TypeAdapter(ClassForm),
            {"class": C, "word": "w", "vocabulary_defaults": [{"term_class": C}, {"term_class": C}]},
            "profile.vocabulary_default_twice",
        ),
        (
            TypeAdapter(ProfileContent),
            {"class_forms": [{"class": C, "word": "w"}, {"class": C, "word": "w"}], "default_class": C},
            "profile.class_twice",
        ),
        (
            TypeAdapter(ProfileContent),
            {"class_forms": [{"class": C, "word": "w"}, {"class": C + "2", "word": "w"}], "default_class": C},
            "profile.word_twice",
        ),
        (
            TypeAdapter(ProfileContent),
            {"class_forms": [{"class": C, "word": "w"}], "default_class": C + "2"},
            "profile.default_class_unknown",
        ),
    ],
)
def test_validator_codes(db, adapter, value, code):
    assert code in validator_codes(adapter, value)
