"""WP-144: ontology checks against CIDOC CRM (ADR-0029 § 7 as amended 2026-11-17): each code, transitive superclasses through CRMsci,
deprecated and reused elements skipped, inactive without CRM, cycles in imports, bounded queries and the endpoint's permissions."""

import pytest
from django.conf import settings
from django.core.management import call_command

from core.models import Project, Release
from core.services.ontology_checks import NO_SUPERCLASS, NO_SUPERPROPERTY, TERM_UNALIGNED, OntologyChecks
from core.services.ontology_reuse import OntologyReuseService
from core.services.projects import ProjectService
from core.services.release_chain import ReleaseChain
from core.services.releases import ReleaseService
from core.services.resources import ResourceService
from core.testing import call, client_for, expected_view
from core.testing.profiles import CRM

SCI = "http://www.cidoc-crm.org/extensions/crmsci/"
CLASS, OBJECT = "owl:Class", "owl:ObjectProperty"


@pytest.fixture(autouse=True)
def _offline(no_network):
    """Parsers never fetch (ADR-0018)."""


@pytest.fixture
def seeds(world):
    """CIDOC CRM and CRMsci (which builds on CRM), public and frozen."""
    folder = settings.FIXTURES_DIR / "seeds" / "cidoc"
    call_command("seed_ontology", str(folder / "CIDOC_CRM_v7.1.3.rdf"), slug="cidoc-crm")
    call_command("seed_ontology", str(folder / "CRMsci_v3.2.rdf"), slug="crmsci")
    return world[0]


def ontology(users, slug: str, builds_on: tuple[str, ...] = ("crmsci",), visibility: str = "public") -> Project:
    refs = [{"project": p, "version": ReleaseService.latest(Project.objects.get(slug=p)).version} for p in builds_on]
    project = ProjectService(users["owner"]).create(
        {"slug": slug, "kind": "ontology", "title": {"en": slug}, "visibility": visibility, "builds_on": refs}
    )
    project.memberships.create(user=users["viewer"], role="viewer")
    return project


def add(project: Project, users, type_: str, **data) -> str:
    refs = {key: [{"uri": uri} for uri in values] for key, values in data.items()}
    return ResourceService(project, users["owner"]).create(type_, None, {"label": {"en": "x"}, **refs}).local_id


def codes(project: Project, user=None) -> dict[str, str]:
    return {item["local_id"]: item["code"] for item in OntologyChecks(project, user).items()}


@pytest.fixture
def app(seeds):
    return seeds, ontology(seeds, "app")


class TestCodes:
    def test_class_without_crm_superclass_until_it_gets_one(self, app):
        users, project = app
        thing = add(project, users, CLASS)
        assert codes(project) == {thing: NO_SUPERCLASS}
        resource = ResourceService(project, users["owner"]).get(thing)
        data = {**resource.data, "subClassOf": [{"uri": CRM + "E22_Human-Made_Object"}]}
        ResourceService(project, users["owner"]).update(thing, data, base=resource.updated_at)
        assert codes(project) == {}

    def test_superclasses_through_crmsci_and_own_classes(self, app):
        users, project = app
        sample = add(project, users, CLASS, subClassOf=[SCI + "S2_Sample_Taking"])  # S2 → S1 → E7
        own_uri = ReleaseService.namespace(ReleaseChain.live(project).own) + sample
        add(project, users, CLASS, subClassOf=[own_uri])
        assert codes(project) == {}

    def test_property_without_crm_superproperty(self, app):
        users, project = app
        prop = add(project, users, OBJECT, range=[CRM + "E22_Human-Made_Object"])
        assert codes(project) == {prop: NO_SUPERPROPERTY}

    def test_term_property_under_a_crm_property_with_a_term_value(self, app):
        users, project = app
        material = add(project, users, CLASS, subClassOf=[CRM + "E57_Material"])  # a term class (E57 → E55)
        uri = ReleaseService.namespace(ReleaseChain.live(project).own) + material
        fine = add(project, users, OBJECT, subPropertyOf=[CRM + "P45_consists_of"], range=[uri])
        note = add(project, users, OBJECT, subPropertyOf=[CRM + "P3_has_note"], range=[uri])
        found = codes(project)
        assert fine not in found
        assert found == {note: TERM_UNALIGNED}

    def test_a_non_term_value_under_p3_is_fine(self, app):
        users, project = app
        add(project, users, "owl:DatatypeProperty", subPropertyOf=[CRM + "P3_has_note"])
        assert codes(project) == {}

    def test_deprecated_elements_are_skipped(self, app):
        users, project = app
        thing = add(project, users, CLASS)
        ReleaseService(users["owner"]).create(project, "1")
        ResourceService(project, users["owner"]).deprecate(thing)
        assert codes(project) == {}

    def test_reused_copies_are_skipped(self, app):
        users, project = app
        release = ReleaseService.latest(Project.objects.get(slug="crmsci"))
        OntologyReuseService(project, users["owner"]).add_elements(release, [SCI + "S2_Sample_Taking"])
        assert codes(project) == {}


class TestActive:
    def test_no_crm_in_the_chain(self, seeds):
        bare = ProjectService(seeds["owner"]).create(
            {"slug": "bare", "kind": "ontology", "title": {"en": "bare"}, "visibility": "public"}
        )
        add(bare, seeds, CLASS)
        checks = OntologyChecks(bare)
        assert (checks.active, checks.items()) == (False, [])

    def test_crm_itself_and_other_kinds(self, seeds, world):
        assert OntologyChecks(Project.objects.get(slug="cidoc-crm")).active is False
        sci = OntologyChecks(
            Project.objects.get(slug="crmsci")
        )  # a frozen import builds on CRM: hints to read (ADR-0029 § 7)
        assert sci.active is True
        assert {item["code"] for item in sci.items()} == {NO_SUPERPROPERTY}  # its classes are all under CRM
        vocabulary = next(iter(world[1].values()))
        assert OntologyChecks(vocabulary).active is False

    def test_other_kinds_read_nothing(self, world, django_assert_num_queries):
        """Review 2026-11-17: the public endpoint on a large documentation or vocabulary project builds no live snapshot."""
        vocabulary = next(iter(world[1].values()))
        with django_assert_num_queries(0):
            checks = OntologyChecks(vocabulary)
            assert (checks.active, checks.items()) == (False, [])

    def test_cycle_in_imports_ends(self, app, django_assert_max_num_queries):
        users, project = app
        sci = ReleaseService.latest(Project.objects.get(slug="crmsci"))
        crm = ReleaseService.latest(Project.objects.get(slug="cidoc-crm"))
        crm.snapshot["imports"] = [{"project": "crmsci", "version": sci.version}]  # CRM ↔ CRMsci
        Release.objects.filter(pk=crm.pk).update(snapshot=crm.snapshot)
        for _ in range(20):
            add(project, users, CLASS)
        with django_assert_max_num_queries(10):  # one chain build, no per-element queries
            checks = OntologyChecks(project)
            assert len(checks.items()) == 20
        assert [r.project.slug for r in checks.chain.releases] == ["app", "crmsci", "cidoc-crm"]

    def test_crm_behind_an_unreadable_import(self, seeds):
        hidden = ontology(seeds, "hidden", builds_on=("cidoc-crm",), visibility="private")
        add(hidden, seeds, CLASS, subClassOf=[CRM + "E1_CRM_Entity"])
        ReleaseService(seeds["owner"]).create(hidden, "1")
        app = ontology(seeds, "app2", builds_on=("hidden",))
        thing = add(app, seeds, CLASS)
        assert OntologyChecks(app, seeds["other"]).active is False  # the chain ends at the private import
        assert codes(app, seeds["viewer"]) == {thing: NO_SUPERCLASS}  # a member of it reaches CRM

    def test_kur_leaves_crm_on_purpose_twice(self, world):
        """Two KuR properties have no CRM superproperty by design (their comments say why; human, 2026-11-17). The type of
        hazard is a term assigned by the risk assessment (`P141_assigned`, value `E1`: the CRM pattern of an attribute
        assignment, WP-182), so it is not under a property whose value is a term class."""
        call_command("seed_cidoc")
        call_command("seed_ontology", str(settings.FIXTURES_DIR / "seeds" / "kur-ontologie.ttl"), slug="kur")
        kur = "https://www.w3id.org/conservation/terms/ontology/"
        assert codes(Project.objects.get(slug="kur")) == {
            kur + "ansprechperson": NO_SUPERPROPERTY,
            kur + "hatArbeitsaufwand": NO_SUPERPROPERTY,
            kur + "gefaehrdungsart": TERM_UNALIGNED,
        }


class TestEndpoint:
    @pytest.mark.parametrize("visibility", ["public", "private"])
    @pytest.mark.parametrize("actor", ["anonymous", "other", "viewer", "owner"])
    def test_permissions(self, seeds, actor, visibility):
        project = ontology(seeds, "app", visibility=visibility)
        thing = add(project, seeds, CLASS)
        response = call(client_for(actor, seeds), "get", f"/api/projects/{project.slug}/ontology-checks")
        assert response.status_code == expected_view(actor, visibility)
        if response.status_code == 200:
            assert response.json() == {"active": True, "items": [{"local_id": thing, "code": NO_SUPERCLASS}]}

    def test_etag_follows_revision_and_imports(self, app):
        users, project = app
        client = client_for("owner", users)
        url = f"/api/projects/{project.slug}/ontology-checks"
        etag = client.get(url).headers["ETag"]
        assert client.get(url, headers={"If-None-Match": etag}).status_code == 304
        add(project, users, CLASS)
        assert client.get(url, headers={"If-None-Match": etag}).status_code == 200
        etag = client.get(url).headers["ETag"]
        project.imports.clear()
        assert client.get(url, headers={"If-None-Match": etag}).json()["active"] is False
