"""WP-137: property candidates across built-on releases (ReleaseChain, ADR-0029 § 3-5): snapshot `imports`, chain order and cycles,
private imports, inherited CRM candidates, term classes, name/identifier roles, reverse candidates and the endpoint's permissions."""

import time

import pytest
from django.conf import settings
from django.core.management import call_command

from core.models import Membership, Project, Release
from core.services.importers.ontology import OntologyImportService
from core.services.naming_properties import NamingProperties
from core.services.profiles import ProfileService
from core.services.projects import ProjectService
from core.services.property_candidates import PropertyCandidates
from core.services.release_chain import ReleaseChain
from core.services.releases import ReleaseService
from core.services.resources import ResourceService
from core.testing import client_for
from core.testing.profiles import CRM

EX = "https://example.org/mine/"
MINE = """@prefix owl: <http://www.w3.org/2002/07/owl#> . @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix dcterms: <http://purl.org/dc/terms/> . @prefix crm: <http://www.cidoc-crm.org/cidoc-crm/> .
@prefix ex: <https://example.org/mine/> .
<https://example.org/mine> a owl:Ontology ; dcterms:title "Mine"@en ; owl:versionInfo "1.0" ; owl:imports crm: .
ex:Obj a owl:Class ; rdfs:label "Object"@en ; rdfs:subClassOf crm:E22_Human-Made_Object .
ex:Stuff a owl:Class ; rdfs:label "Stuff"@en ; rdfs:subClassOf crm:E57_Material .
ex:material a owl:ObjectProperty ; rdfs:label "material"@en ; rdfs:domain ex:Obj ; rdfs:range ex:Stuff .
ex:elsewhere a owl:ObjectProperty ; rdfs:label "elsewhere"@en ; rdfs:domain ex:Obj ; rdfs:range <https://example.org/nowhere> .
ex:title a owl:DatatypeProperty ; rdfs:label "title"@en ; rdfs:subPropertyOf rdfs:label ; rdfs:domain ex:Obj .
ex:number a owl:ObjectProperty ; rdfs:label "number"@en ; rdfs:subPropertyOf crm:P1_is_identified_by ; rdfs:domain ex:Obj ;
    rdfs:range crm:E42_Identifier .
"""


def small(name: str, imports: str = "") -> bytes:
    base = f"https://example.org/{name}/"
    owl_imports = f" ; owl:imports <https://example.org/{imports}>" if imports else ""
    return f"""@prefix owl: <http://www.w3.org/2002/07/owl#> . @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
<https://example.org/{name}> a owl:Ontology ; rdfs:label "{name}"@en ; owl:versionInfo "1.0"{owl_imports} .
<{base}C> a owl:Class ; rdfs:label "{name} class"@en .
<{base}p> a owl:ObjectProperty ; rdfs:label "{name} property"@en ; rdfs:domain <{base}C> .
""".encode()


@pytest.fixture(autouse=True)
def _offline(no_network):
    """Parsers never fetch (ADR-0018)."""


@pytest.fixture
def crm(world):
    """CIDOC CRM (public, frozen) and the public ontology `mine` built on it."""
    users, _ = world
    folder = settings.FIXTURES_DIR / "seeds" / "cidoc"
    call_command("seed_ontology", str(folder / "CIDOC_CRM_v7.1.3.rdf"), slug="cidoc-crm")
    mine, _ = OntologyImportService(users["owner"]).run(MINE.encode(), "m.ttl", "mine", "frozen", visibility="public")
    return users, ReleaseService.latest(mine)


def by_uri(found: list[dict]) -> dict[str, dict]:
    return {c["uri"]: c for c in found}


class TestSnapshotImports:
    def test_an_ontology_release_records_what_it_builds_on(self, crm):
        _, release = crm
        assert release.snapshot["imports"] == [{"project": "cidoc-crm", "version": "7.1.3"}]
        assert ReleaseService.latest(Project.objects.get(slug="cidoc-crm")).snapshot["imports"] == []

    def test_other_kinds_have_no_imports(self, world):
        _, projects = world
        vocabulary = next(iter(projects.values()))
        assert "imports" not in ReleaseService.snapshot(vocabulary)


class TestChain:
    def test_own_release_first_then_built_on(self, crm):
        _, release = crm
        chain = ReleaseChain(release)
        assert [r.project.slug for r in chain.releases] == ["mine", "cidoc-crm"]
        assert chain.source(CRM + "P45_consists_of") == {
            "project": "cidoc-crm",
            "version": "7.1.3",
            "title": {"und": "cidoc-crm"},
            "own": False,
        }

    def test_cycle_gives_each_release_once(self, world, django_assert_max_num_queries):
        users, _ = world
        service = OntologyImportService(users["owner"])
        b, _ = service.run(small("b"), "b.ttl", "b", "frozen", visibility="public")
        a, _ = service.run(small("a", imports="b"), "a.ttl", "a", "frozen", visibility="public")
        b_release = ReleaseService.latest(b)
        b_release.snapshot["imports"] = [{"project": "a", "version": "1.0"}]  # b builds on a: CRMsci ↔ CRMinf
        Release.objects.filter(pk=b_release.pk).update(snapshot=b_release.snapshot)
        release = ReleaseService.latest(a)
        with django_assert_max_num_queries(4):
            chain = ReleaseChain(release)
        assert [r.project.slug for r in chain.releases] == ["a", "b"]
        found = PropertyCandidates(release).for_class("https://example.org/b/C")
        assert [c["uri"] for c in found] == ["https://example.org/b/p"]

    def test_live_chain_reads_current_resources_and_imports(self, crm):
        users, release = crm
        project = ProjectService(users["owner"]).create(
            {
                "slug": "now",
                "kind": "ontology",
                "title": {"en": "now"},
                "builds_on": [{"project": "mine", "version": "1.0"}],
            }
        )
        thing = ResourceService(project, users["owner"]).create("owl:Class", None, {"label": {"en": "now"}}).local_id
        chain = ReleaseChain.live(project, users["owner"])
        assert [r.project.slug for r in chain.releases] == ["now", "mine", "cidoc-crm"]
        assert chain.own.pk is None and not Release.objects.filter(project=project).exists()
        assert ReleaseService.namespace(chain.own) + thing in chain.rows

    def test_missing_version_is_skipped(self, crm):
        _, release = crm
        release.snapshot["imports"] = [{"project": "cidoc-crm", "version": "9"}, {"project": "gone", "version": "1"}]
        assert [r.project.slug for r in ReleaseChain(release).releases] == ["mine"]

    def test_private_built_on_release_of_someone_else_adds_and_reveals_nothing(self, world):
        users, _ = world
        service = OntologyImportService(users["owner"])
        hidden, _ = service.run(small("hidden"), "h.ttl", "hidden", "frozen", visibility="private")
        a, _ = service.run(small("a", imports="hidden"), "a.ttl", "a", "frozen", visibility="public")
        release = ReleaseService.latest(a)
        assert release.snapshot["imports"] == [{"project": "hidden", "version": "1.0"}]
        hidden_class = "https://example.org/hidden/C"
        stranger = PropertyCandidates(release, users["other"])
        assert [r.project.slug for r in stranger.chain.releases] == ["a"]
        assert stranger.for_class(hidden_class, inherited=True) == stranger.for_class(
            "https://example.org/x", inherited=True
        )
        assert "hidden" not in repr(stranger.for_class("https://example.org/a/C", inherited=True))
        Membership.objects.create(project=hidden, user=users["editor"], role="viewer")
        member = PropertyCandidates(release, users["editor"]).for_class(hidden_class)
        assert [(c["uri"], c["source"]["project"]) for c in member] == [("https://example.org/hidden/p", "hidden")]


class TestCrmCandidates:
    def test_inherited_crm_properties_after_own_ones(self, crm):
        _, release = crm
        own = PropertyCandidates(release).for_class(EX + "Obj")
        assert {c["uri"] for c in own} == {EX + "material", EX + "elsewhere", EX + "title", EX + "number"}
        started = time.perf_counter()
        found = PropertyCandidates(release).for_class(EX + "Obj", inherited=True)
        print(
            f"inherited candidates of a CRM subclass: {(time.perf_counter() - started) * 1000:.0f} ms"
        )  # task 7, not asserted
        assert found[: len(own)] == own
        p45 = by_uri(found)[CRM + "P45_consists_of"]
        assert (p45["inherited"], p45["source"]["project"], p45["source"]["own"]) == (True, "cidoc-crm", False)
        assert len(found) == len(by_uri(found))

    def test_term_classes_across_releases(self, crm):
        _, release = crm
        found = by_uri(PropertyCandidates(release).for_class(EX + "Obj"))
        assert found[EX + "material"]["ranges"] == [{"uri": EX + "Stuff", "label": {"en": "Stuff"}, "term": True}]
        assert found[EX + "elsewhere"]["ranges"] == [{"uri": "https://example.org/nowhere", "label": {}, "term": False}]
        p2 = by_uri(PropertyCandidates(release).for_class(CRM + "E1_CRM_Entity"))[CRM + "P2_has_type"]
        assert p2["ranges"][0]["term"] is True  # the root itself

    def test_roles(self, crm):
        _, release = crm
        found = by_uri(PropertyCandidates(release).for_class(EX + "Obj", inherited=True))
        assert found[EX + "title"]["role"] == NamingProperties.NAME  # subproperty of rdfs:label
        assert found[EX + "number"]["role"] == NamingProperties.IDENTIFIER  # P1 with E42
        assert found[CRM + "P1_is_identified_by"]["role"] == NamingProperties.NAME  # P1 with its own range, E41
        assert found[CRM + "P102_has_title"]["role"] == NamingProperties.NAME
        assert found[EX + "material"]["role"] is None

    def test_reverse_candidates(self, crm):
        _, release = crm
        found = by_uri(
            PropertyCandidates(release).for_class(CRM + "E22_Human-Made_Object", inherited=True, reverse=True)
        )
        p31 = found[CRM + "P31_has_modified"]
        assert (p31["reverse"], p31["inverse"]) == (True, CRM + "P31i_was_modified_by")
        partner = ReleaseChain(release).rows[CRM + "P31i_was_modified_by"]["data"]["label"]
        assert p31["reverse_label"] == partner and partner
        assert {r["uri"] for r in p31["ranges"]} == {CRM + "E11_Modification"}
        assert all(c["kind"] == "object" and c["reverse"] for c in found.values())

    def test_role_rules(self):
        role = NamingProperties.role
        assert role({"http://purl.org/dc/terms/identifier"}, set()) == "identifier"
        assert role({CRM + "P1_is_identified_by"}, {CRM + "E41_Appellation"}) == "name"
        assert role({EX + "x"}, set()) is None


class TestEndpoint:
    URL = "/api/projects/prof/profile/properties"

    @pytest.fixture
    def profile(self, crm):
        """A private form on `mine`, readable by its members only."""
        users, release = crm
        prof = ProjectService(users["owner"]).create({"slug": "prof", "kind": "profile", "title": {"en": "Form"}})
        ProfileService(users["owner"]).start(prof, "mine", release.version, EX + "Obj")
        return users

    def test_reader_gets_inherited_and_reverse_candidates(self, profile):
        response = client_for("owner", profile).get(self.URL, {"class": EX + "Obj", "inherited": "true"})
        assert response.status_code == 200
        assert CRM + "P45_consists_of" in {c["uri"] for c in response.json()}
        reverse = client_for("owner", profile).get(
            self.URL, {"class": EX + "Obj", "inherited": "true", "reverse": "true"}
        )
        assert CRM + "P31_has_modified" in {c["uri"] for c in reverse.json()}

    def test_non_member_of_a_private_profile(self, profile):
        assert client_for("other", profile).get(self.URL, {"class": EX + "Obj", "reverse": "true"}).status_code == 404
