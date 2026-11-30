"""WP-072: the same URIs in several projects — overlap warnings (readable projects only), link resolution order, seeds, deletes
that detach links from other projects, explicit binding sources."""

import pytest
from django.conf import settings
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command

from core.management.commands.seed_cidoc import SEEDS as CIDOC_SEEDS
from core.models import Project, Release, ResourceLink, VocabularySource
from core.services.errors import Conflict
from core.services.importers.ontology import OntologyImportService
from core.services.importers.vocabulary import VocabularyImportService
from core.services.links import LinkBuilder
from core.services.profiles import ProfileService
from core.services.projects import ProjectService
from core.services.resources import ResourceService
from core.services.uri_overlaps import UriOverlapService
from core.testing import call, client_for
from core.schemas.profiles import one_form
from core.testing.profiles import REUSED, set_fields
from core.testing.records import EX, documentation, field, step
from core.testing.vocabularies import EX as VOC, GOOD, ttl

CONCEPT, SCHEME, CLASS_A = VOC + "a", VOC + "scheme", "https://example.org/r/A"
SEED = "../fixtures/seeds/conservationthesaurus.ttl"


@pytest.fixture(autouse=True)
def _offline(no_network):
    """Parsers never fetch (ADR-0018)."""


def vocabulary(user, slug: str, visibility: str = "public", mode: str = "frozen") -> Project:
    project, _ = VocabularyImportService(user).run(
        ttl(GOOD), "v.ttl", slug, mode, visibility=visibility, addresses="file" if mode == "continued" else None
    )
    return project


def no_ref(_local_id):
    return None


def resolve(project: Project, user, uri: str):
    return LinkBuilder(project, no_ref, user).resolve_uri(uri)


# --- overlaps --------------------------------------------------------------------------------------------------------
class TestOverlaps:
    def test_each_kind_for_a_readable_project(self, world):
        users, _ = world
        first = vocabulary(users["owner"], "first")
        mine = ProjectService(users["owner"]).create(
            {"slug": "own-ns", "kind": "vocabulary", "title": {"en": "n"}, "namespace": "https://example.org/ns/"}
        )
        service = UriOverlapService(users["owner"])
        by_uri = service.overlaps(uri=first.uri, element_uris=[CONCEPT, VOC + "b", "AAAAAA"])
        assert by_uri == [{"project": "first", "title": first.title, "uri": True, "namespace": False, "elements": 2}]
        assert service.overlaps(namespace="https://example.org/ns/")[0]["project"] == mine.slug
        derived = service.overlaps(namespace=settings.BASE_URI + "own-ns/")
        assert derived == [] and service.overlaps(namespace=settings.BASE_URI + "first/")[0]["namespace"]

    def test_unreadable_projects_are_never_reported(self, world):
        users, _ = world
        hidden = vocabulary(users["other"], "hidden", visibility="private")
        assert UriOverlapService(users["owner"]).overlaps(uri=hidden.uri, element_uris=[CONCEPT]) == []
        assert UriOverlapService(None).overlaps(uri=hidden.uri) == []
        assert UriOverlapService(users["other"]).overlaps(uri=hidden.uri)[0]["project"] == "hidden"

    def test_large_import_costs_a_few_queries(self, world, django_assert_max_num_queries):
        users, _ = world
        vocabulary(users["owner"], "first")
        uris = [f"{VOC}c{i}" for i in range(2000)] + [CONCEPT]
        with django_assert_max_num_queries(4):
            assert UriOverlapService(users["owner"]).overlaps(uri=SCHEME, element_uris=uris)[0]["elements"] == 1


class TestImportWarnings:
    def test_thesaurus_imported_twice_reports_the_first(self, world):
        users, _ = world
        call_command("seed_vocabulary", SEED, slug="conservationthesaurus")
        project, report = VocabularyImportService(users["owner"]).run(
            open(SEED, "rb").read(), "t.ttl", "copy", "frozen"
        )
        warning = report["warnings"][0]
        assert (warning["code"], warning["project"], warning["uri"], warning["elements"]) == (
            "uri_overlap",
            "conservationthesaurus",
            True,
            1024,
        )
        assert (
            project is not None and "warnings" not in project.import_report
        )  # never stored: other readers see the report

    def test_reused_ontology_warns_only_for_its_namespace(self, world):
        users, _ = world
        OntologyImportService(users["owner"]).run(REUSED.encode(), "o.ttl", "orig", "frozen", visibility="public")
        ProjectService(users["owner"]).create(
            {"slug": "own-ns", "kind": "ontology", "title": {"en": "n"}, "namespace": "https://example.org/own/"}
        )
        _, report = OntologyImportService(users["owner"]).run(REUSED.encode(), "o.ttl", "re", "reused", dry_run=True)
        assert report["warnings"] == []  # same elements as `orig`: expected when reusing
        _, report = OntologyImportService(users["owner"]).run(
            REUSED.encode(), "o.ttl", "re", "reused", dry_run=True, namespace="https://example.org/own/"
        )
        assert [(w["project"], w["namespace"], w["elements"]) for w in report["warnings"]] == [("own-ns", True, 0)]

    @pytest.mark.parametrize(
        "actor,visibility,reported",
        [("owner", "private", True), ("other", "private", False), ("other", "public", True)],
    )
    def test_api_dry_run(self, world, actor, visibility, reported):
        users, _ = world
        vocabulary(users["owner"], "first", visibility=visibility)
        data = {"slug": "second", "mode": "frozen", "dry_run": "true", "file": SimpleUploadedFile("v.ttl", ttl(GOOD))}
        response = client_for(actor, users).post("/api/projects/import/vocabulary", data)
        assert response.status_code == 200
        assert [w["project"] for w in response.json()["report"]["warnings"]] == (["first"] if reported else [])


class TestProjectWarnings:
    NS = "https://example.org/shared/"

    @pytest.mark.parametrize(
        "visibility,actor,reported",
        [("public", "other", True), ("private", "other", False), ("private", "owner", True)],
    )
    def test_create_with_an_own_namespace(self, world, visibility, actor, reported):
        users, _ = world
        ProjectService(users["owner"]).create(
            {
                "slug": "taken",
                "kind": "vocabulary",
                "title": {"en": "t"},
                "namespace": self.NS,
                "visibility": visibility,
            }
        )
        body = {"slug": "mine", "kind": "vocabulary", "title": {"en": "m"}, "namespace": self.NS}
        response = call(client_for(actor, users), "post", "/api/projects", body)
        assert response.status_code == 201
        assert [w["project"] for w in response.json()["warnings"]] == (["taken"] if reported else [])

    def test_update_warns_only_when_the_namespace_changes(self, world):
        users, _ = world
        ProjectService(users["owner"]).create(
            {"slug": "taken", "kind": "vocabulary", "title": {"en": "t"}, "namespace": self.NS}
        )
        client = client_for("owner", users)
        response = call(client, "patch", "/api/projects/private-vocab", {"namespace": self.NS})
        assert response.status_code == 200 and response.json()["warnings"][0]["namespace"]
        assert call(client, "patch", "/api/projects/private-vocab", {"title": {"en": "x"}}).json()["warnings"] == []
        assert (
            call(
                client_for("viewer", users), "patch", "/api/projects/private-vocab", {"namespace": self.NS}
            ).status_code
            == 403
        )


# --- link resolution (D5) ---------------------------------------------------------------------------------------------
class TestResolution:
    def test_private_copy_of_someone_else_never_wins(self, world, ontology):
        users, _ = world
        public = vocabulary(users["owner"], "public-copy")
        vocabulary(users["other"], "private-copy", visibility="private")
        doc = documentation(users, ontology, [field([step(EX + "name")], "text", "text", "Name")])
        assert resolve(doc, users["owner"], CONCEPT).project == public

    def test_only_a_private_match_stays_unresolved(self, world):
        users, projects = world
        vocabulary(users["other"], "private-copy", visibility="private")
        assert resolve(projects["public"], users["owner"], CONCEPT) is None

    def test_two_public_copies_resolve_through_the_pinned_binding(self, world, ontology):
        users, _ = world
        vocabulary(users["owner"], "copy-1")
        second = vocabulary(users["owner"], "copy-2")
        doc = documentation(users, ontology, [field([step(EX + "name")], "text", "text", "Name")], slug="free")
        assert resolve(doc, users["owner"], CONCEPT) is None
        source = VocabularySource.objects.get(project=second).pk
        bound = documentation(
            users,
            ontology,
            [field([step(EX + "type")], "concept", "picker", "Type", bindings=[{"source": source, "scheme": SCHEME}])],
            slug="bound",
        )
        assert resolve(bound, users["owner"], CONCEPT).project == second

    def test_many_public_copies_do_not_hide_the_connected_one(self, world, ontology):
        """Review 2026-11-12: public copies created first must not crowd the connected match out of a capped query."""
        users, _ = world
        for n in range(25):
            copy = Project.objects.create(
                slug=f"squat-{n}", kind=Project.Kind.VOCABULARY, title={"en": "s"}, visibility=Project.Visibility.PUBLIC
            )
            copy.resources.create(type="skos:Concept", local_id=CONCEPT, data={})
        bound_copy = vocabulary(users["owner"], "bound-copy")
        source = VocabularySource.objects.get(project=bound_copy).pk
        doc = documentation(
            users,
            ontology,
            [field([step(EX + "type")], "concept", "picker", "Type", bindings=[{"source": source, "scheme": SCHEME}])],
        )
        assert resolve(doc, users["owner"], CONCEPT).project == bound_copy

    def test_binding_to_an_unreadable_source_does_not_connect(self, world, ontology):
        users, _ = world
        public = vocabulary(users["owner"], "public-copy")
        hidden = VocabularySource.objects.get(project=vocabulary(users["other"], "hidden", visibility="private")).pk
        doc = documentation(
            users,
            ontology,
            [field([step(EX + "type")], "concept", "picker", "Type", bindings=[{"source": hidden, "scheme": SCHEME}])],
        )
        assert resolve(doc, users["owner"], CONCEPT).project == public

    def test_ontology_imports_choose_among_public_copies(self, world):
        users, _ = world
        first, _ = OntologyImportService(users["owner"]).run(
            REUSED.encode(), "o.ttl", "o1", "frozen", visibility="public"
        )
        OntologyImportService(users["owner"]).run(REUSED.encode(), "o.ttl", "o2", "frozen", visibility="public")
        mine = ProjectService(users["owner"]).create({"slug": "mine", "kind": "ontology", "title": {"en": "m"}})
        child = {"label": {"en": "C"}, "subClassOf": [{"uri": CLASS_A}]}
        unresolved = ResourceService(mine, users["owner"]).create("owl:Class", None, child)
        assert ResourceLink.objects.get(source=unresolved).target is None
        mine.imports.add(first.releases.get())  # imports name a release (ADR-0025 B3)
        resolved = ResourceService(mine, users["owner"]).create("owl:Class", None, child)
        assert ResourceLink.objects.get(source=resolved).target.project == first

    def test_same_project_comes_first(self, world):
        users, _ = world
        vocabulary(users["owner"], "public-copy")
        own = vocabulary(users["owner"], "own", mode="continued")
        local = own.resources.get(local_id=CONCEPT)
        assert (
            LinkBuilder(own, lambda lid: local if lid == CONCEPT else None, users["owner"]).resolve_uri(CONCEPT)
            == local
        )


# --- seeds (D7) -------------------------------------------------------------------------------------------------------
class TestSeeds:
    def test_seed_under_another_slug_loads_nothing_new(self, db, tmp_path):
        path = tmp_path / "v.ttl"
        path.write_bytes(ttl(GOOD))
        call_command("seed_vocabulary", str(path), slug="seed-1")
        call_command("seed_vocabulary", str(path), slug="seed-2")
        assert not Project.objects.filter(slug="seed-2").exists()

    def test_a_user_project_with_the_uri_does_not_stop_a_seed(self, world, tmp_path):
        users, _ = world
        vocabulary(users["other"], "squatter")
        path = tmp_path / "v.ttl"
        path.write_bytes(ttl(GOOD))
        call_command("seed_vocabulary", str(path), slug="seed-1")
        assert Project.objects.filter(slug="seed-1").exists()

    def test_demo_on_seeds_under_other_slugs(self, db):
        for command, file, slug in (
            ("seed_vocabulary", "conservationthesaurus.ttl", "conservationthesaurus"),
            ("seed_ontology", "kur-ontologie.ttl", "kur"),
            ("seed_profile", "kur-shapes.ttl", "kur-standard"),
        ):
            call_command(command, f"../fixtures/seeds/{file}", slug=slug)
        before = Project.objects.count()
        call_command("seed_demo")
        assert Project.objects.count() == before + len(CIDOC_SEEDS)  # only CRM and its extensions are new (WP-120)


# --- deletes (D9, D10) ------------------------------------------------------------------------------------------------
@pytest.fixture
def linked(world):
    """`owner`'s unreleased reused ontology; `other` links to class A from a public and from a private project of their own."""
    users, _ = world
    project, _ = OntologyImportService(users["owner"]).run(
        REUSED.encode(), "o.ttl", "reused-onto", "reused", visibility="public"
    )
    sources = []
    for visibility in ("public", "private"):
        foreign = ProjectService(users["other"]).create(
            {"slug": f"from-{visibility}", "kind": "ontology", "title": {"en": "f"}, "visibility": visibility}
        )
        data = {"label": {"en": "B"}, "subClassOf": [{"uri": CLASS_A}]}
        sources.append(ResourceService(foreign, users["other"]).create("owl:Class", None, data))
    assert all(ResourceLink.objects.get(source=s).target is not None for s in sources)
    return users, project, sources


def assert_unresolved(sources):
    for source in sources:
        link = ResourceLink.objects.get(source=source)
        source.refresh_from_db()
        assert (link.target, link.target_uri, source.data["subClassOf"]) == (None, CLASS_A, [{"uri": CLASS_A}])


class TestDeletes:
    def test_project_delete_detaches_links_from_other_projects(self, linked):
        users, _, sources = linked
        assert client_for("owner", users).delete("/api/projects/reused-onto").status_code == 204
        assert_unresolved(sources)

    def test_project_delete_still_needs_the_owner(self, linked):
        users, _, _ = linked
        assert client_for("other", users).delete("/api/projects/reused-onto").status_code == 403

    def test_resource_delete_detaches_links_from_other_projects(self, linked):
        users, project, sources = linked
        ResourceService(project, users["owner"]).delete(CLASS_A)
        assert not project.resources.filter(local_id=CLASS_A).exists()
        assert_unresolved(sources)

    def test_same_project_referrers_still_block_and_are_the_only_ones_named(self, linked):
        users, project, _ = linked
        own = ResourceService(project, users["owner"]).create(
            "owl:Class", None, {"label": {"en": "C"}, "subClassOf": [{"ref": CLASS_A}]}
        )
        with pytest.raises(Conflict) as exc:
            ResourceService(project, users["owner"]).delete(CLASS_A)
        assert exc.value.errors == [own.local_id]


# --- explicit binding source (D6) ------------------------------------------------------------------------------------
class TestBindingSource:
    def _profile(self, users, ontology_project):
        profile = ProjectService(users["owner"]).create({"slug": "pp", "kind": "profile", "title": {"en": "p"}})
        ProfileService(users["owner"]).create(
            profile, Release.objects.filter(project=ontology_project).last(), **one_form(EX + "Doc", [])
        )
        return profile

    def _save(self, users, profile) -> dict:
        concept = field([step(EX + "type")], "concept", "picker", "Type", bindings=[{"scheme": SCHEME}])
        return set_fields(users["owner"], profile, [concept]).class_forms[0]["fields"][0]["bindings"][0]

    def test_ambiguous_scheme_stores_the_chosen_source(self, world, ontology):
        users, _ = world
        first = vocabulary(users["owner"], "copy-1")
        vocabulary(users["owner"], "copy-2")
        assert (
            self._save(users, self._profile(users, ontology))["source"]
            == VocabularySource.objects.get(project=first).pk
        )

    def test_unique_scheme_stays_without_source(self, world, ontology):
        users, _ = world
        vocabulary(users["owner"], "copy-1")
        vocabulary(users["other"], "hidden", visibility="private")  # not usable by the owner: no ambiguity
        assert self._save(users, self._profile(users, ontology)).get("source") is None
