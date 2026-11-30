"""WP-094: properties a form section may add (PropertyCandidates, D1-D3), the endpoint's permissions, and added fields round trip."""

import pytest
from django.core.management import call_command

from core.models import Membership, Profile, Project
from core.services.importers.ontology import OntologyImportService
from core.schemas.profiles import DEFAULT_WIDGET, ProfileField
from core.services.profile_schema import ProfileSchemaBuilder, scalar_schema
from core.services.property_candidates import PropertyCandidates
from core.services.releases import ReleaseService
from core.testing import client_for
from core.testing.profiles import (
    CRM,
    DOMAIN_ONTOLOGY,
    EX,
    XSD,
    content,
    first_form,
    import_profile,
    reimport,
    set_fields,
)

OWN = ["Count", "Flag", "has part", "Name", "Page", "Year"]


@pytest.fixture(autouse=True)
def _offline(no_network):
    """Parsers never fetch (ADR-0018)."""


@pytest.fixture
def setup(world):
    """A data model `onto` and an editable profile `prof` on it (root class ex:Doc), both public unless a test says otherwise."""
    users, _ = world
    OntologyImportService(users["owner"]).run(
        DOMAIN_ONTOLOGY.encode(), "o.ttl", "onto", "continued", visibility="public", addresses="file"
    )
    prof, _ = import_profile(users["owner"], slug="prof", mode="continued", visibility="public")
    Membership.objects.create(project=prof, user=users["editor"], role="editor")
    return users, prof


def candidates(cls: str, inherited: bool = False) -> list[dict]:
    release = ReleaseService.get(Project.objects.get(slug="onto"), "1.0")
    return PropertyCandidates(release).for_class(cls, inherited)


def labels(found: list[dict]) -> list[str]:
    return [c["label"]["en"] for c in found]


class TestCandidates:
    def test_own_properties_by_label_deprecated_left_out(self, setup):
        assert labels(candidates(EX + "Doc")) == OWN
        assert not any(c["inherited"] for c in candidates(EX + "Doc"))

    def test_inherited_adds_superclass_then_no_domain(self, setup):
        found = candidates(EX + "Doc", inherited=True)
        assert labels(found) == [*OWN, "General", "Free"]
        assert [c["inherited"] for c in found[-2:]] == [True, True]

    def test_unknown_class_is_empty_without_inherited(self, setup):
        assert candidates("https://example.org/nothing") == []
        assert labels(candidates("https://example.org/nothing", inherited=True)) == ["Free"]

    def test_value_kind_by_range(self, setup):
        by_label = {c["label"]["en"]: c for c in candidates(EX + "Doc")}
        assert {k: (c["value_kind"], c["datatype"]) for k, c in by_label.items()} == {
            "Name": ("text", XSD + "string"),
            "Count": ("number", XSD + "integer"),
            "Year": ("date", XSD + "gYear"),
            "Page": ("uri", None),
            "Flag": ("text", XSD + "boolean"),
            "has part": (None, None),
        }
        part = by_label["has part"]
        assert part["kind"] == "object"
        assert part["ranges"] == [{"uri": EX + "Part", "label": {"en": "Part"}, "term": False}]
        assert part["source"] == {"project": "onto", "version": "1.0", "title": {"en": "Onto"}, "own": True}
        assert by_label["Name"]["definition"] == {"en": "What it is called"}
        assert by_label["Page"]["definition"] == {"en": "A web page"}  # rdfs:comment when there is no definition

    def test_a_class_anywhere_in_the_domain_list_fits(self, setup):
        for cls in ("Obj", "Sample"):
            (either,) = candidates(EX + cls)
            assert (either["label"], either["inherited"]) == ({"en": "Either"}, False)
        assert [(r["uri"], r["label"]) for r in either["ranges"]] == [
            (EX + "Part", {"en": "Part"}),
            (EX + "Thing", {"en": "Thing"}),
        ]

    def test_a_superclass_in_the_domain_list_fits_when_inherited(self, setup):
        assert candidates(EX + "SubSample") == []
        either = next(c for c in candidates(EX + "SubSample", inherited=True) if c["label"] == {"en": "Either"})
        assert either["inherited"] is True

    def test_cycle_in_superclasses_ends(self, setup):
        release = ReleaseService.get(Project.objects.get(slug="onto"), "1.0")
        checker = PropertyCandidates(release)
        checker.chain.rows[EX + "Thing"]["data"]["subClassOf"] = [{"uri": EX + "Doc"}]
        assert checker.superclasses(EX + "Doc") == [EX + "Thing"]


class TestEndpoint:
    URL = "/api/projects/prof/profile/properties"

    def test_reader_of_a_public_profile(self, setup):
        users, _ = setup
        response = client_for("anonymous", users).get(self.URL, {"class": EX + "Doc", "inherited": "true"})
        assert response.status_code == 200
        assert [c["label"]["en"] for c in response.json()] == [*OWN, "General", "Free"]

    def test_stranger_on_a_private_profile(self, setup):
        users, prof = setup
        Project.objects.filter(pk=prof.pk).update(visibility="private")
        assert client_for("other", users).get(self.URL, {"class": EX + "Doc"}).status_code == 404
        assert client_for("editor", users).get(self.URL, {"class": EX + "Doc"}).status_code == 200

    def test_data_model_the_reader_cannot_read(self, setup):
        users, _ = setup
        Project.objects.filter(slug="onto").update(visibility="private")
        assert client_for("other", users).get(self.URL, {"class": EX + "Doc"}).status_code == 404
        assert client_for("owner", users).get(self.URL, {"class": EX + "Doc"}).status_code == 200

    @pytest.mark.parametrize("cls", ["not an iri", "javascript:alert(1)", ""])
    def test_class_must_be_an_http_iri(self, setup, cls):
        users, _ = setup
        assert client_for("editor", users).get(self.URL, {"class": cls}).status_code == 422

    def test_unknown_class_is_an_empty_list(self, setup):
        users, _ = setup
        assert client_for("editor", users).get(self.URL, {"class": "https://example.org/nothing"}).json() == []


# --- added fields: save, reload, record form, SHACL round trip ------------------------------------------------------------------------
COUNT = {
    "path": [{"property": EX + "count"}],
    "label": {"en": "Count"},
    "value_kind": "number",
    "datatype": XSD + "integer",
    "widget": "number",
    "order": 200,
}
PART = {
    "path": [{"property": EX + "hasPart", "class": EX + "Part"}],
    "label": {"en": "has part"},
    "value_kind": "entity",
    "target_class": EX + "Part",
    "widget": "details",
    "order": 210,
}
PART_NOTE = {
    "path": [{"property": EX + "hasPart", "class": EX + "Part"}, {"property": EX + "partNote"}],
    "label": {"en": "Part note"},
    "value_kind": "text",
    "datatype": XSD + "string",
    "widget": "text",
    "order": 220,
}


def save_added(users, prof, *added) -> Profile:
    form = first_form(Profile.objects.get(project=prof))
    prof.refresh_from_db()
    return set_fields(users["editor"], prof, form["fields"] + list(added), form["groups"], prof.revision)


class TestAddedFields:
    def test_saved_reloaded_released_and_in_the_record_form(self, setup):
        users, prof = setup
        save_added(users, prof, COUNT, PART, PART_NOTE)
        profile = Profile.objects.get(project=prof)
        assert {f["label"]["en"] for f in first_form(profile)["fields"]} >= {"Count", "has part", "Part note"}
        ReleaseService(users["owner"]).create(prof, "0.2")
        fields = ReleaseService.get(prof, "0.2").snapshot["profile"]["class_forms"][0]["fields"]
        structure = ProfileSchemaBuilder(fields, {EX + "Doc"}).structure()
        assert "count" in structure["properties"] and "partNote" in structure["properties"]["hasPart"]["properties"]
        assert reimport(profile) == content(profile)

    def test_same_property_with_another_class_gets_its_own_key(self, setup):
        users, prof = setup
        other = {
            **PART,
            "path": [{"property": CRM + "P70_documents", "class": EX + "Thing"}],
            "target_class": EX + "Thing",
            "label": {"en": "Thing"},
            "order": 230,
        }
        save_added(users, prof, other)
        keys = ProfileSchemaBuilder(first_form(Profile.objects.get(project=prof))["fields"], {EX + "Doc"}).structure()[
            "properties"
        ]
        assert {"P70_documents@Part", "P70_documents@Obj", "P70_documents@Thing"} <= set(keys)


# The value types of "What is entered here?" (WP-124 D1): range → designer suggestion → valid field → JSON Schema type.
OFFERED = {
    "string": ("text", XSD + "string", "text", {"type": "string", "maxLength": 10_000}),
    "integer": ("number", XSD + "integer", "number", {"type": "integer"}),
    "decimal": ("number", XSD + "decimal", "number", {"type": "number"}),
    "date": ("date", XSD + "date", "date", {"type": "string", "maxLength": 100, "format": "date"}),
    "boolean": ("text", XSD + "boolean", "checkbox", {"type": "boolean"}),
    "anyURI": ("uri", None, "text", {"type": "string", "format": "uri", "maxLength": 2000}),
}


@pytest.mark.parametrize("name", OFFERED)
def test_every_offered_value_type_becomes_a_fitting_field(name):
    kind, datatype, widget, schema = OFFERED[name]
    assert PropertyCandidates.value_kind(XSD + name) == (kind, datatype)
    assert widget in (DEFAULT_WIDGET[kind], "checkbox")
    field = ProfileField(path=[{"property": EX + "p"}], value_kind=kind, datatype=datatype, widget=widget)
    assert scalar_schema(field.model_dump()) == schema


def test_kur_object_section(db):
    """KuR: the object section lists the properties whose domain is the object class first. Every KuR property has a domain and
    the object's superclasses are CIDOC CRM classes outside the release, so the toggle keeps the list (inheritance: TestCandidates)."""
    call_command("seed_ontology", "../fixtures/seeds/kur-ontologie.ttl", slug="kur")
    release = ReleaseService.latest(Project.objects.get(slug="kur"))
    objekt = "https://www.w3id.org/conservation/terms/ontology/Objekt"
    own = PropertyCandidates(release).for_class(objekt)
    assert own and all(not c["inherited"] for c in own)
    assert "https://www.w3id.org/conservation/terms/ontology/ansprechperson" in {c["uri"] for c in own}
    more = PropertyCandidates(release).for_class(objekt, inherited=True)
    assert more[: len(own)] == own
