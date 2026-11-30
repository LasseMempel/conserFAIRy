"""WP-016: SHACL profile import (constructs, strictness, ontology rule), ProfileService (update, derive, pin), API permissions, KuR seed."""

import json

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from rdflib import Graph

from core.models import Membership, Profile, Project
from core.services.errors import Conflict, Invalid, NotFound
from core.services.importers.profile import ProfileImportService
from core.services.importers.shacl import ShaclProfileMapper
from core.services.profile_tree import HERE, PART, THERE, local_name, relation
from core.services.profiles import ProfileService
from core.testing import call, client_for
from core.schemas.profiles import class_form, one_form
from core.testing.profiles import CRM, EX, GOOD, HEADER, XSD, first_form, import_profile, set_fields, ttl


CYCLIC_SH_IN = """s:DocShape sh:property [ sh:path ex:unit ; sh:name "Unit"@en ; sh:nodeKind sh:IRI ; sh:in _:l ] .
_:l <http://www.w3.org/1999/02/22-rdf-syntax-ns#first> <http://e/1> ; <http://www.w3.org/1999/02/22-rdf-syntax-ns#rest> _:l ."""


def mapped(body: str):
    return ShaclProfileMapper(Graph().parse(data=ttl(body), format="turtle")).map()


def relations(result) -> dict:  # label → relation of each entity field, from the import's pages (WP-227 D1)
    pages = {form["class"] for form in result.extra["class_forms"]}
    return {label: relation(f, pages) for label, f in by_label(result).items() if f["value_kind"] == "entity"}


def by_label(result) -> dict:
    return {f["label"]["en"]: f for f in result.extra["class_forms"][0]["fields"]}


@pytest.fixture(autouse=True)
def _offline(no_network):
    """Parsers never fetch (ADR-0018)."""


# --- mapping per construct ----------------------------------------------------------------------
class TestMapping:
    def test_header_groups_and_plain_field(self):
        result = mapped(GOOD)
        assert result.header["title"] == {"en": "Test profile"} and result.version == "0.1"
        assert result.extra["ontology"] == "https://example.org/onto" and "default_class" not in result.extra
        assert result.extra["class_forms"][0]["groups"] == [
            {"id": "https://example.org/shapes/Admin", "label": {"en": "Admin"}, "order": 1}
        ]
        name = by_label(result)["Name"]
        assert name == {
            "path": [{"property": EX + "name"}],
            "label": {"en": "Name", "de": "Name"},
            "order": 10,
            "description": {"en": "Help"},
            "obligation": "mandatory",
            "group": "https://example.org/shapes/Admin",
            "value_kind": "text",
            "datatype": XSD + "string",
            "widget": "text",
        }
        assert result.report["unsupported"] == [] and result.report["fields"] == 8

    def test_intermediate_and_inverse_steps(self):
        fields = by_label(mapped(GOOD))
        assert fields["Date"]["path"] == [
            {"property": CRM + "P4_has_time-span", "class": CRM + "E52_Time-Span"},
            {"property": CRM + "P82_at_some_time_within"},
        ]
        assert fields["Date"]["value_kind"] == "date" and "repeat_at" not in fields["Date"]
        assert fields["Creator"]["path"] == [{"property": CRM + "P94_has_created", "inverse": True}]
        assert fields["Creator"]["value_kind"] == "text_or_uri" and fields["Creator"]["repeat_at"] == 0

    def test_qualified_steps_sections_and_references(self):
        result = mapped(GOOD)
        fields = by_label(result)
        part, objects = fields["Part"], fields["Objects"]
        assert part["path"] == [{"property": CRM + "P70_documents", "class": EX + "Part"}]
        assert (part["value_kind"], part["target_class"], part["obligation"]) == ("entity", EX + "Part", "mandatory")
        assert "nesting" not in part and (relations(result)["Part"], relations(result)["Objects"]) == (PART, HERE)
        assert "repeat_at" not in part and objects["repeat_at"] == 0
        labels = [f["label"]["en"] for f in result.extra["class_forms"][0]["fields"]]
        assert labels.index("Part") < labels.index("Type")  # a section precedes its parts
        assert fields["Type"]["path"][0] == part["path"][0]

    def test_concepts_options_and_widgets(self):
        fields = by_label(mapped(GOOD))
        assert fields["Type"]["value_kind"] == "concept" and fields["Type"]["widget"] == "picker"
        assert fields["Type"]["bindings"] == [
            {
                "scheme": "https://example.org/voc/scheme",
                "roots": ["https://example.org/voc/a"],
                "select": "leaf",
                "allow_manual": True,
            }
        ]
        assert (fields["Unit"]["value_kind"], fields["Unit"]["options"], fields["Unit"]["widget"]) == (
            "uri",
            [{"value": "http://qudt.org/vocab/unit/M", "label": {}}],
            "select",
        )
        assert fields["Note"]["widget"] == "textarea"

    def test_option_labels_literal_options_and_booleans(self):  # WP-069
        body = (
            GOOD.replace(
                "sh:in ( <http://qudt.org/vocab/unit/M> )",
                "sh:in ( <http://qudt.org/vocab/unit/M> <http://qudt.org/vocab/unit/CentiM> )",
            )
            + """
<http://qudt.org/vocab/unit/M> rdfs:label "Meter"@de, "metre"@en .
s:DocShape sh:property [ sh:path ex:stage ; sh:name "Stage"@en ; sh:datatype xsd:string ; sh:in ( "vor" "nach" ) ;
                         cfy:obligation cfy:optional ; sh:order 90 ] ;
           sh:property [ sh:path ex:pests ; sh:name "Pests"@en ; sh:datatype xsd:boolean ; dash:editor dash:BooleanSelectEditor ;
                         cfy:obligation cfy:optional ; sh:order 95 ] .
"""
        )
        fields = by_label(mapped(body))
        assert fields["Unit"]["options"] == [
            {"value": "http://qudt.org/vocab/unit/M", "label": {"de": "Meter", "en": "metre"}},
            {"value": "http://qudt.org/vocab/unit/CentiM", "label": {}},
        ]
        assert (fields["Stage"]["value_kind"], fields["Stage"]["options"]) == (
            "text",
            [{"value": "vor", "label": {}}, {"value": "nach", "label": {}}],
        )
        assert (fields["Pests"]["datatype"], fields["Pests"]["widget"]) == (XSD + "boolean", "checkbox")

    def test_unfitting_editor_falls_back_to_the_default_widget(self):  # WP-022 E5
        result = mapped(
            GOOD.replace(
                "sh:datatype xsd:date ; sh:maxCount 1 ;",
                "sh:datatype xsd:date ; sh:maxCount 1 ; dash:editor dash:AutoCompleteEditor ;",
            )
        )
        assert by_label(result)["Date"]["widget"] == "date"
        assert result.report["notes"] == {"dash:editor does not fit the value kind; default widget used": 1}

    def test_plain_iri_options_of_old_profiles_are_read(self):
        field = {
            "path": [{"property": CRM + "P91_has_unit"}],
            "value_kind": "uri",
            "widget": "select",
            "options": ["http://qudt.org/vocab/unit/M"],
        }
        assert class_form(ProfileService.validate(**one_form(EX + "Doc", [field])), EX + "Doc")["fields"][0][
            "options"
        ] == [{"value": "http://qudt.org/vocab/unit/M", "label": {}}]

    def test_iri_options_must_be_iris(self):
        field = {
            "path": [{"property": CRM + "P91_has_unit"}],
            "value_kind": "uri",
            "widget": "select",
            "options": [{"value": "metre"}],
        }
        with pytest.raises(Invalid):
            ProfileService.validate(**one_form(EX + "Doc", [field]))

    def test_repeat_inside_a_section_indexes_the_full_path(self):
        body = GOOD.replace(
            'sh:path crm:P3_has_note ; sh:name "Note"@en ;',
            'sh:path crm:P3_has_note ; sh:name "Note"@en ; sh:minCount 0 ;',
        )
        note = by_label(mapped(body))["Note"]
        assert len(note["path"]) == 2 and note["repeat_at"] == 1

    def test_qualified_leaf_with_a_class_keeps_its_value_kind(self):
        body = (
            GOOD
            + """s:PartShape sh:property [ sh:path crm:P2_has_type ; sh:qualifiedValueShape [ sh:class ex:Obj ; sh:nodeKind sh:IRI ] ;
            sh:qualifiedMinCount 0 ; sh:name "Kind"@en ; cfy:obligation cfy:optional ] ."""
        )
        kind = by_label(mapped(body))["Kind"]
        assert kind["value_kind"] == "uri" and kind["path"][-1]["class"] == EX + "Obj"

    def test_repeat_at_an_intermediate_step(self):
        body = GOOD.replace(
            "sh:path crm:P4_has_time-span ; sh:class crm:E52_Time-Span ; sh:maxCount 1 ;",
            "sh:path crm:P4_has_time-span ; sh:class crm:E52_Time-Span ;",
        )
        assert by_label(mapped(body))["Date"]["repeat_at"] == 0

    def test_unsupported_constructs_are_reported_with_location(self):
        body = (
            GOOD
            + """s:DocShape sh:property [ sh:path ( crm:P1_is_identified_by crm:P190_has_symbolic_content ) ; sh:name "Seq"@en ] ;
            sh:property [ sh:path crm:P2_has_type ; sh:name "Either"@en ; sh:or ( [ sh:datatype xsd:string ] [ sh:nodeKind sh:IRI ] ) ] ."""
        )
        unsupported = mapped(body).report["unsupported"]
        assert {"construct": "sh:or", "location": CRM + "P2_has_type"} in unsupported
        assert {
            "construct": "sequence or complex path",
            "location": "https://example.org/shapes/DocShape",
        } in unsupported

    def test_cycles_become_parts_without_fields(self):
        body = (
            GOOD
            + 's:PartShape sh:property [ sh:path ex:back ; sh:name "Back"@en ; sh:class ex:Part ; sh:node s:PartShape ] .'
        )
        result = mapped(body)
        assert relations(result)["Back"] == PART
        assert any("cycle" in u["construct"] for u in result.report["unsupported"])

    def test_a_link_back_to_the_root_shape_is_a_relation(self):  # WP-142: no cycle, the walk never enters a root shape
        body = (
            GOOD
            + 's:PartShape sh:property [ sh:path ex:back ; sh:name "Back"@en ; sh:class ex:Doc ; sh:node s:DocShape ] .'
        )
        result = mapped(body)
        assert (relations(result)["Back"], result.report["unsupported"]) == (HERE, [])

    def test_depth_cap(self):
        chain = "".join(
            f"""s:L{i}Shape a sh:NodeShape ; sh:targetClass ex:L{i} ; sh:property [ sh:path ex:down ; sh:name "L{i + 1}"@en ;
            sh:class ex:L{i + 1} ; sh:node s:L{i + 1}Shape ] .\n"""
            for i in range(12)
        )
        body = HEADER.replace("s:DocShape", "s:L0Shape") + chain
        result = mapped(body)
        assert (relations(result)["L10"], relations(result)["L11"]) == (PART, PART)
        assert "L12" not in by_label(result)  # the eleventh section is not walked into

    def test_blank_node_cycle_is_rejected(self):
        """Inner shapes are blank nodes, which the section guard does not see; the path cap ends the walk (no RecursionError)."""
        body = (
            GOOD
            + "s:DocShape sh:property _:loop . _:loop sh:path ex:down ; sh:node _:inner . _:inner sh:property _:loop ."
        )
        with pytest.raises(Invalid) as exc:
            mapped(body)
        assert "longer than 30 steps" in " ".join(exc.value.errors)

    def test_shared_sections_have_a_work_budget(self, monkeypatch):
        """No cycle, but every shape uses the next one three times: the walk would grow as 3^depth."""
        monkeypatch.setattr("core.services.importers.shacl.MAX_VISITS", 500)
        chain = "".join(
            f"s:L{i}Shape a sh:NodeShape ; sh:targetClass ex:L{i} ; "
            + " ; ".join(
                f'sh:property [ sh:path ex:p{j} ; sh:name "L{i}-{j}"@en ; sh:class ex:L{i + 1} ; sh:node s:L{i + 1}Shape ]'
                for j in range(3)
            )
            + " .\n"
            for i in range(10)
        )
        with pytest.raises(Invalid) as exc:
            mapped(HEADER.replace("s:DocShape", "s:L0Shape") + chain)
        assert "more than 500 property shapes" in " ".join(exc.value.errors)

    def test_obligation_is_derived_when_missing(self):
        result = mapped(GOOD.replace("cfy:obligation cfy:mandatory ; sh:order 10", "sh:order 10"))
        assert by_label(result)["Name"]["obligation"] == "mandatory"
        assert result.report["notes"] == {"obligation derived from sh:minCount": 1}

    @pytest.mark.parametrize(
        "body,needle",
        [
            ("s:x a sh:NodeShape .", "no cfy:Profile"),
            (HEADER.replace(" ; cfy:rootShape s:DocShape", "") + "s:DocShape a sh:NodeShape .", "cfy:rootShape"),
            (GOOD + 's:DocShape sh:property [ sh:path ex:x ; sh:name "a"@en, "b"@en ] .', "more than one value"),
            (GOOD + 's:DocShape sh:property [ sh:path ex:y ; sh:name "y"@en ; sh:order "first" ] .', "not an integer"),
            (HEADER + 's:DocShape a sh:NodeShape ; sh:targetClass "Doc" .', "a class IRI"),  # WP-077
            (GOOD + CYCLIC_SH_IN, "sh:in list is not a valid RDF list"),  # WP-077
        ],
    )
    def test_invalid_files_are_rejected(self, body, needle):
        with pytest.raises(Invalid) as exc:
            mapped(body)
        assert needle in exc.value.message + " ".join(exc.value.errors)


# --- import service --------------------------------------------------------------------------------
class TestImport:
    def test_ontology_must_be_available(self, world):
        users, _ = world
        with pytest.raises(Invalid, match="Import the ontology first"):
            import_profile(users["other"])
        hidden = Project.objects.create(
            slug="hidden", kind="ontology", origin="frozen", uri="https://example.org/onto", title={"en": "h"}
        )
        Membership.objects.create(project=hidden, user=users["owner"], role="owner")
        with pytest.raises(Invalid, match="Import the ontology first"):  # a private ontology of others is not revealed
            import_profile(users["other"])

    def test_frozen_import_with_base_release(self, world, ontology):
        users, _ = world
        project, report = import_profile(users["other"])
        profile = Profile.objects.get(project=project)
        assert (project.kind, project.origin, project.uri, project.license) == (
            "profile",
            "frozen",
            "https://example.org/shapes",
            "https://creativecommons.org/licenses/by/4.0/",
        )
        assert profile.ontology_release == ontology.releases.get()
        snapshot = project.releases.get(version="0.1").snapshot["profile"]
        assert snapshot == {"class_forms": profile.class_forms, "ontology": {"project": "onto", "version": "1.0"}}
        assert report["ontology_project"] == "onto" and report["bindings_without_source"] == [
            "https://example.org/voc/scheme"
        ]
        assert (
            CRM + "P70_documents" in report["properties_outside_ontology"]
            and EX + "name" not in report["properties_outside_ontology"]
        )

    def test_bindings_resolve_to_a_vocabulary_by_scheme(self, world, ontology):
        users, _ = world
        Project.objects.filter(slug="public-vocab").update(uri="https://example.org/voc/scheme")
        from core.services.sources.service import VocabularySourceService

        VocabularySourceService.ensure_internal(Project.objects.get(slug="public-vocab"))
        _, report = import_profile(users["other"], dry_run=True)
        assert report["bindings_without_source"] == []

    @pytest.mark.parametrize(
        "content,name,needle",
        [
            (
                b'{"@context": "https://example.org/ctx.jsonld", "@id": "https://example.org/shapes"}',
                "p.jsonld",
                "Remote JSON-LD contexts",
            ),
            (
                b'<?xml version="1.0"?><!DOCTYPE r [<!ENTITY a "x"><!ENTITY b "&a;&a;&a;&a;&a;&a;&a;&a;&a;&a;">'
                + b"".join(
                    f'<!ENTITY c{i} "{"&b;" * 10 if i == 0 else f"&c{i - 1};" * 10}">'.encode() for i in range(7)
                )
                + b"]><r>&c6;</r>",
                "p.rdf",
                "could not be read",
            ),
        ],
    )
    def test_parser_security(self, db, content, name, needle):
        with pytest.raises(Invalid, match=needle):
            ProfileImportService().run(content, name, "prof", "frozen")


# --- profile service ---------------------------------------------------------------------------------
class TestProfileService:
    def test_update_rules(self, world, ontology):
        users, _ = world
        frozen, _ = import_profile(users["other"])
        content = first_form(Profile.objects.get(project=frozen))
        with pytest.raises(Conflict, match="read-only"):
            set_fields(None, frozen, content["fields"], content["groups"])
        continued, _ = import_profile(users["other"], slug="prof-c", mode="continued")
        continued.refresh_from_db()
        revision = continued.revision
        set_fields(None, continued, content["fields"][:2], content["groups"])
        continued.refresh_from_db()
        assert len(first_form(Profile.objects.get(project=continued))["fields"]) == 2
        assert continued.revision == revision + 1
        with pytest.raises(Invalid, match="Invalid profile"):
            set_fields(None, continued, [content["fields"][0]] * 2)  # duplicate path, unknown group

    def test_create_requires_an_iri_class(self, world, ontology):  # WP-077, AUDIT-11
        users, _ = world
        source, _ = import_profile(users["other"])
        profile = Profile.objects.get(project=source)
        target = Project.objects.create(slug="bare", kind="profile", title={"en": "b"})
        with pytest.raises(Invalid) as exc:
            ProfileService().create(target, profile.ontology_release, **one_form("not an iri <>", []))
        assert "class_forms.0.class" in " ".join(exc.value.errors)
        assert not Profile.objects.filter(project=target).exists()

    def test_derive_and_pin(self, world, ontology):
        users, _ = world
        source, _ = import_profile(users["other"])
        copy = ProfileService(users["viewer"]).derive(source, "0.1", "my-prof")
        derived = Profile.objects.get(project=copy)
        assert (copy.origin, copy.visibility, copy.memberships.get().user) == ("new", "private", users["viewer"])
        assert (
            derived.derived_from == source.releases.get()
            and derived.class_forms == Profile.objects.get(project=source).class_forms
        )
        documentation = Project.objects.create(slug="doc", kind="documentation", title={"en": "d"})
        assert ProfileService(users["other"]).pin(documentation, "prof", "0.1")[0].version == "0.1"
        with pytest.raises(NotFound):  # the derived copy is private to its owner
            ProfileService(users["other"]).pin(documentation, "my-prof", "0.1")
        with pytest.raises(Invalid, match="documentation"):
            ProfileService(users["other"]).pin(source, "prof", "0.1")


# --- API -----------------------------------------------------------------------------------------------
OBJECTS_STEP, PART_STEP = [
    {"property": CRM + "P70_documents", "class": EX + c} for c in ("Obj", "Part")
]  # GOOD: Obj page
NAME_STEP, BACK_STEP = {"property": EX + "name"}, {"property": EX + "of", "inverse": True}


def with_field(body: dict, path: list, kind: str, **extra) -> dict:
    """`body` with one more field on its first page (`entity` fields link objects)."""
    form, widget = body["class_forms"][0], {"entity": {"widget": "details", "target_class": EX + "Obj"}}
    new = {"path": path, "value_kind": kind, "order": 99, **widget.get(kind, {"widget": "text"}), **extra}
    return {**body, "class_forms": [{**form, "fields": form["fields"] + [new]}, *body["class_forms"][1:]]}


class TestApi:
    @pytest.fixture
    def profiles(self, world, ontology):
        users, _ = world
        public, _ = import_profile(users["owner"], slug="pub-prof", mode="continued", visibility="public")
        private, _ = import_profile(users["owner"], slug="priv-prof", mode="continued")
        for project in (public, private):
            for name in ("viewer", "contributor", "editor"):
                Membership.objects.create(project=project, user=users[name], role=name)
        return users

    @pytest.mark.parametrize(
        "actor,slug,expected",
        [
            ("anonymous", "pub-prof", 200),
            ("anonymous", "priv-prof", 404),
            ("other", "priv-prof", 404),
            ("viewer", "priv-prof", 200),
        ],
    )
    def test_get(self, profiles, actor, slug, expected):
        assert client_for(actor, profiles).get(f"/api/projects/{slug}/profile").status_code == expected

    @pytest.mark.parametrize(
        "actor,expected", [("anonymous", 401), ("other", 403), ("contributor", 403), ("editor", 200), ("owner", 200)]
    )
    def test_update(self, profiles, actor, expected):
        client = client_for(actor, profiles)
        body = client_for("owner", profiles).get("/api/projects/pub-prof/profile").json()
        response = call(
            client,
            "put",
            "/api/projects/pub-prof/profile",
            {"revision": body["revision"], "class_forms": body["class_forms"]},
        )
        assert response.status_code == expected
        if expected == 200:
            assert response.json()["revision"] == body["revision"] + 1 and response.json()["widgets"]["date"] == [
                "date",
                "select",
            ]

    def test_stale_revision_is_refused_with_the_current_profile(self, profiles):  # WP-022 E2
        editor = client_for("editor", profiles)
        body = editor.get("/api/projects/pub-prof/profile").json()
        edit = {"revision": body["revision"], "class_forms": body["class_forms"]}
        assert call(editor, "put", "/api/projects/pub-prof/profile", edit).status_code == 200
        form = body["class_forms"][0]
        stale = call(
            client_for("owner", profiles),
            "put",
            "/api/projects/pub-prof/profile",
            {**edit, "class_forms": [{**form, "fields": form["fields"][:1]}]},
        )
        assert stale.status_code == 409 and stale.json()["current"]["revision"] == body["revision"] + 1
        current = editor.get("/api/projects/pub-prof/profile").json()
        assert len(current["class_forms"][0]["fields"]) == len(form["fields"])  # nothing overwritten

    def test_widget_must_fit_the_value_kind(self, profiles):  # WP-022 E5
        owner = client_for("owner", profiles)
        body = owner.get("/api/projects/pub-prof/profile").json()
        form = body["class_forms"][0]
        fields = [{**f, "widget": "picker"} if f["value_kind"] == "date" else f for f in form["fields"]]
        response = call(
            owner,
            "put",
            "/api/projects/pub-prof/profile",
            {"revision": body["revision"], "class_forms": [{**form, "fields": fields}]},
        )
        assert response.status_code == 422 and "does not fit" in response.content.decode()

    @pytest.mark.parametrize(
        "change,code",
        [
            (
                lambda body: {**body, "class_forms": body["class_forms"] + body["class_forms"][:1]},
                "profile.class_twice",
            ),
            (lambda body: {**body, "class_forms": [{**body["class_forms"][0], "word": "doc"}]}, "extra_forbidden"),
            (lambda body: {**body, "default_class": body["class_forms"][0]["class"]}, "extra_forbidden"),  # WP-172
            (lambda body: with_field(body, [OBJECTS_STEP], "entity", nesting="reference"), "extra_forbidden"),  # WP-227
            (lambda body: with_field(body, [OBJECTS_STEP, NAME_STEP], "text"), "profile.path_through_page"),
            (lambda body: with_field(body, [PART_STEP, BACK_STEP], "entity"), "profile.inverse_link_in_part"),
            (lambda body: with_field(body, [BACK_STEP], "entity"), "profile.list_back_reference_missing"),
        ],
    )
    def test_class_form_rules(self, profiles, change, code):  # WP-134 task 1, WP-227 D1
        owner = client_for("owner", profiles)
        body = owner.get("/api/projects/pub-prof/profile").json()
        assert "root_class" not in body and "fields" not in body and "default_class" not in body
        edit = change({"revision": body["revision"], "class_forms": body["class_forms"]})
        response = call(owner, "put", "/api/projects/pub-prof/profile", edit)
        assert response.status_code == 422 and code in json.dumps(response.json())

    @pytest.mark.parametrize(
        "actor,slug,expected",
        [
            ("anonymous", "pub-prof", 401),
            ("other", "pub-prof", 201),
            ("other", "priv-prof", 404),
            ("viewer", "priv-prof", 201),
        ],
    )
    def test_derive(self, profiles, actor, slug, expected):
        call(client_for("owner", profiles), "post", f"/api/projects/{slug}/releases", {"version": "2"})
        response = call(
            client_for(actor, profiles),
            "post",
            f"/api/projects/{slug}/profile/derive",
            {"version": "2", "slug": "copy"},
        )
        assert response.status_code == expected
        if expected == 201:
            assert response.json()["role"] == "owner" and response.json()["kind"] == "profile"

    @pytest.mark.parametrize("actor,expected", [("anonymous", 401), ("editor", 403), ("owner", 200)])
    def test_pin(self, profiles, actor, expected):
        documentation = Project.objects.create(slug="doc", kind="documentation", title={"en": "d"})
        for name in ("editor", "owner"):
            Membership.objects.create(project=documentation, user=profiles[name], role=name)
        response = call(
            client_for(actor, profiles),
            "put",
            "/api/projects/doc/profile/pin",
            {"profile": "pub-prof", "version": "0.1"},
        )
        assert response.status_code == expected

    def test_import_endpoint(self, profiles):
        def upload(actor):
            data = {"slug": "api-prof", "mode": "frozen", "file": SimpleUploadedFile("p.ttl", ttl(GOOD))}
            return client_for(actor, profiles).post("/api/projects/import/profile", data)

        assert upload("anonymous").status_code == 401
        response = upload("other")
        assert response.status_code == 201 and response.json()["report"]["fields"] == 8

    def test_import_endpoint_reports_a_cyclic_sh_in_list(self, profiles):  # WP-077, AUDIT-10
        data = {"slug": "cyc-prof", "mode": "frozen", "file": SimpleUploadedFile("p.ttl", ttl(GOOD + CYCLIC_SH_IN))}
        response = client_for("other", profiles).post("/api/projects/import/profile", data)
        assert response.status_code == 422 and "sh:in list" in response.content.decode()


def test_seed_profile_installs_the_kur_standard_profile(db):
    """Acceptance: KuR profile on the KuR ontology, bindings resolving to the thesaurus, nothing unsupported (summary snapshot)."""
    from django.core.management import call_command

    call_command("seed_ontology", "../fixtures/seeds/kur-ontologie.ttl", slug="kur")
    call_command("seed_vocabulary", "../fixtures/seeds/conservationthesaurus.ttl", slug="conservationthesaurus")
    call_command("seed_profile", "../fixtures/seeds/kur-shapes.ttl", slug="kur-standard")
    call_command("seed_profile", "../fixtures/seeds/kur-shapes.ttl", slug="kur-standard")  # idempotent
    project = Project.objects.get(slug="kur-standard")
    profile = Profile.objects.get(project=project)
    report = project.import_report
    assert (project.origin, project.visibility, project.releases.get().version) == ("frozen", "public", "0.4")
    assert profile.class_forms[0]["class"] == "https://www.w3id.org/conservation/terms/ontology/Objekt"  # page order
    assert report["unsupported"] == [] and report["bindings_without_source"] == [] and report["notes"] == {}
    fields = [f for form in profile.class_forms for f in form["fields"]]
    pages = {form["class"] for form in profile.class_forms}
    kinds = {}
    for field in fields:
        kinds[field["value_kind"]] = kinds.get(field["value_kind"], 0) + 1
    summary = {
        "fields": len(fields),
        "forms": {local_name(form["class"]): len(form["fields"]) for form in profile.class_forms},
        "groups": [g["label"]["de"] for g in first_form(profile)["groups"]],
        "kinds": kinds,
        "sections": sum(1 for f in fields if relation(f, pages) == PART),
        "relations": {f"stored_{k}": sum(1 for f in fields if relation(f, pages) == k) for k in (HERE, THERE)},
        "obligations": {
            level: sum(1 for f in fields if f["obligation"] == level)
            for level in ("mandatory", "conditional", "recommended", "optional")
        },
        "bound": sorted(f["label"]["de"] for f in fields if f.get("bindings")),
        "yes_no": sorted(f["label"]["de"] for f in fields if f.get("datatype", "").endswith("#boolean")),
        "choices": {
            f["label"]["de"]: [o["label"].get("en", o["value"].rsplit("/", 1)[-1]) for o in f["options"]]
            for f in fields
            if f.get("options")
        },
    }
    assert summary == json.loads(SNAPSHOT), json.dumps(summary, ensure_ascii=False)


# Summary of the KuR profile (2026-11-24, object as hub WP-182; class forms from WP-161; obligation levels WP-046, input types WP-069); check its plausibility when the seeds change.
SNAPSHOT = """{"fields": 155,
 "forms": {"Objekt": 41, "Dokumentation": 13, "Eingriff": 8, "Einrichtung": 1, "Erhaltungskonzept": 3, "Erhaltungsmassnahme": 11,
  "Gefaehrdungsbewertung": 6, "Monitoring": 9, "Person": 1, "Probe": 4, "Probennahme": 8, "Untersuchung": 13,
  "Untersuchungsgeraet": 3, "Zustandserfassung": 34},
 "groups": ["Präventive Konservierung", "Objektbeschreibung"],
 "kinds": {"entity": 58, "text": 50, "text_or_uri": 17, "date": 11, "uri": 9, "concept": 4, "number": 6}, "sections": 20,
 "relations": {"stored_here": 27, "stored_there": 11},
 "obligations": {"mandatory": 53, "conditional": 27, "recommended": 35, "optional": 40},
 "bound": ["Eingriff", "Schadensphänomen", "Verwendetes Material (Eingriff)", "bisherige Umgebungsbedingungen"],
 "yes_no": ["Klimawerte", "Lichtexposition", "Schadstoffe", "biologischer Befall"],
 "choices": {"Einheit (Zeitaufwand)": ["minutes", "hours", "days"],
  "Erfassungszeitpunkt (Zustandserfassung)": ["before intervention", "after intervention", "during intervention", "monitoring"],
  "Einheit (Höhe)": ["millimetre (mm)", "centimetre (cm)", "metre (m)"], "Einheit (Breite)": ["millimetre (mm)", "centimetre (cm)", "metre (m)"],
  "Einheit (Tiefe)": ["millimetre (mm)", "centimetre (cm)", "metre (m)"], "Einheit (Durchmesser)": ["millimetre (mm)", "centimetre (cm)", "metre (m)"],
  "Einheit (Masse)": ["gram (g)", "kilogram (kg)"]}}"""
