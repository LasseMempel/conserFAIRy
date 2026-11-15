"""WP-094: properties a form section may add (PropertyCandidates, D1-D3), the endpoint's permissions, and added fields round trip."""
import pytest
from django.core.management import call_command

from core.models import Membership, Profile, Project
from core.services.importers.ontology import OntologyImportService
from core.schemas.profiles import DEFAULT_WIDGET, ProfileField
from core.services.profile_schema import ProfileSchemaBuilder, scalar_schema
from core.services.profiles import ProfileService
from core.services.property_candidates import PropertyCandidates
from core.services.releases import ReleaseService
from core.testing import client_for
from core.tests_profile_schema import reimport
from core.tests_profiles import CRM, EX, XSD, import_profile

ONTOLOGY = """@prefix owl: <http://www.w3.org/2002/07/owl#> . @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix dcterms: <http://purl.org/dc/terms/> . @prefix ex: <https://example.org/onto/> . @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
@prefix skos: <http://www.w3.org/2004/02/skos/core#> .
<https://example.org/onto> a owl:Ontology ; dcterms:title "Onto"@en ; owl:versionInfo "1.0" .
ex:Thing a owl:Class ; rdfs:label "Thing"@en .
ex:Doc a owl:Class ; rdfs:subClassOf ex:Thing . ex:Part a owl:Class ; rdfs:label "Part"@en . ex:Obj a owl:Class .
ex:name a owl:DatatypeProperty ; rdfs:label "Name"@en ; skos:definition "What it is called"@en ; rdfs:domain ex:Doc ;
    rdfs:range xsd:string .
ex:count a owl:DatatypeProperty ; rdfs:label "Count"@en ; rdfs:domain ex:Doc ; rdfs:range xsd:integer .
ex:year a owl:DatatypeProperty ; rdfs:label "Year"@en ; rdfs:domain ex:Doc ; rdfs:range xsd:gYear .
ex:page a owl:DatatypeProperty ; rdfs:label "Page"@en ; rdfs:domain ex:Doc ; rdfs:range xsd:anyURI ; rdfs:comment "A web page"@en .
ex:flag a owl:DatatypeProperty ; rdfs:label "Flag"@en ; rdfs:domain ex:Doc ; rdfs:range xsd:boolean .
ex:hasPart a owl:ObjectProperty ; rdfs:label "has part"@en ; rdfs:domain ex:Doc ; rdfs:range ex:Part .
ex:general a owl:DatatypeProperty ; rdfs:label "General"@en ; rdfs:domain ex:Thing .
ex:free a owl:DatatypeProperty ; rdfs:label "Free"@en .
ex:old a owl:DatatypeProperty ; rdfs:label "Old"@en ; rdfs:domain ex:Doc ; owl:deprecated true .
ex:partNote a owl:DatatypeProperty ; rdfs:label "Part note"@en ; rdfs:domain ex:Part .
ex:Sample a owl:Class . ex:SubSample a owl:Class ; rdfs:subClassOf ex:Sample .
ex:either a owl:ObjectProperty ; rdfs:label "Either"@en ; rdfs:domain [ owl:unionOf (ex:Obj ex:Sample) ] ;
    rdfs:range [ owl:unionOf (ex:Part ex:Thing) ] .
"""
OWN = ["Count", "Flag", "has part", "Name", "Page", "Year"]


@pytest.fixture(autouse=True)
def _offline(no_network):
    """Parsers never fetch (ADR-0018)."""


@pytest.fixture
def setup(world):
    """A data model `onto` and an editable profile `prof` on it (root class ex:Doc), both public unless a test says otherwise."""
    users, _ = world
    OntologyImportService(users["owner"]).run(ONTOLOGY.encode(), "o.ttl", "onto", "continued", visibility="public")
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
            "Name": ("text", XSD + "string"), "Count": ("number", XSD + "integer"), "Year": ("date", XSD + "gYear"),
            "Page": ("uri", None), "Flag": ("text", XSD + "boolean"), "has part": (None, None)}
        part = by_label["has part"]
        assert (part["kind"], part["range"], part["range_label"]) == ("object", EX + "Part", {"en": "Part"})
        assert part["ranges"] == [EX + "Part"]
        assert by_label["Name"]["definition"] == {"en": "What it is called"}
        assert by_label["Page"]["definition"] == {"en": "A web page"}  # rdfs:comment when there is no definition

    def test_a_class_anywhere_in_the_domain_list_fits(self, setup):
        for cls in ("Obj", "Sample"):
            (either,) = candidates(EX + cls)
            assert (either["label"], either["inherited"]) == ({"en": "Either"}, False)
        assert (either["range"], either["ranges"], either["range_label"]) == (EX + "Part", [EX + "Part", EX + "Thing"], {"en": "Part"})

    def test_a_superclass_in_the_domain_list_fits_when_inherited(self, setup):
        assert candidates(EX + "SubSample") == []
        either = next(c for c in candidates(EX + "SubSample", inherited=True) if c["label"] == {"en": "Either"})
        assert either["inherited"] is True

    def test_cycle_in_superclasses_ends(self, setup):
        release = ReleaseService.get(Project.objects.get(slug="onto"), "1.0")
        checker = PropertyCandidates(release)
        checker.rows[EX + "Thing"]["data"]["subClassOf"] = [{"uri": EX + "Doc"}]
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
COUNT = {"path": [{"property": EX + "count"}], "label": {"en": "Count"}, "value_kind": "number", "datatype": XSD + "integer",
         "widget": "number", "order": 200}
PART = {"path": [{"property": EX + "hasPart", "class": EX + "Part"}], "label": {"en": "has part"}, "value_kind": "entity",
        "nesting": "inline", "target_class": EX + "Part", "widget": "details", "order": 210}
PART_NOTE = {"path": [{"property": EX + "hasPart", "class": EX + "Part"}, {"property": EX + "partNote"}], "label": {"en": "Part note"},
             "value_kind": "text", "datatype": XSD + "string", "widget": "text", "order": 220}


def save_added(users, prof, *added) -> Profile:
    profile = Profile.objects.get(project=prof)
    prof.refresh_from_db()
    return ProfileService(users["editor"]).update(prof, profile.fields + list(added), profile.groups, prof.revision)


class TestAddedFields:
    def test_saved_reloaded_released_and_in_the_record_form(self, setup):
        users, prof = setup
        save_added(users, prof, COUNT, PART, PART_NOTE)
        profile = Profile.objects.get(project=prof)
        assert {f["label"]["en"] for f in profile.fields} >= {"Count", "has part", "Part note"}
        ReleaseService(users["owner"]).create(prof, "0.2")
        fields = ReleaseService.get(prof, "0.2").snapshot["profile"]["fields"]
        structure = ProfileSchemaBuilder(fields).structure()
        assert "count" in structure["properties"] and "partNote" in structure["properties"]["hasPart"]["properties"]
        assert reimport(profile) == {"fields": profile.fields, "groups": profile.groups}

    def test_same_property_with_another_class_gets_its_own_key(self, setup):
        users, prof = setup
        other = {**PART, "path": [{"property": CRM + "P70_documents", "class": EX + "Thing"}], "target_class": EX + "Thing",
                 "label": {"en": "Thing"}, "order": 230}
        save_added(users, prof, other)
        keys = ProfileSchemaBuilder(Profile.objects.get(project=prof).fields).structure()["properties"]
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
    assert more[:len(own)] == own
