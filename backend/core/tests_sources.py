"""WP-018: vocabulary sources — internal source lifecycle, internal adapter (search, tree, path), permissions (Q29), bindings."""

import time

import pytest
from django.db import connection

from core.models import Project, Resource, VocabularySource
from core.schemas.skos import BROADER, CONCEPT
from core.services.graph import GraphService
from core.services.projects import ProjectService
from core.services.record_forms import effective_fields
from core.services.record_validation import RecordValidator
from core.services.releases import ReleaseService
from core.services.resources import ResourceService
from core.services.sources.bindings import BindingChecker
from core.services.sources.service import VocabularySourceService
from core.testing import ACTORS, client_for, expected_view

NS = "https://www.w3id.org/conserfairy/"
CONCEPTS = [  # notation, label de, parent, extra data
    ("SCHADN", "Schaden", None, {}),
    ("FEUCHT", "Feuchtigkeitsschaden", "SCHADN", {"altLabel": {"de": ["Nässeschaden"]}}),
    ("KRRSN2", "Korrosion", "SCHADN", {}),
    ("LCHKRS", "Lochkorrosion", "KRRSN2", {}),
    ("MATERL", "Material", None, {}),
    ("ESENXX", "Eisen", "MATERL", {}),
    ("ALTKNS", "Korrosionsschaden alt", "SCHADN", {}),
]


def uri(project: Project, notation: str) -> str:
    return f"{NS}{project.slug}/{notation}"


def fill(project: Project) -> VocabularySource:
    service = ResourceService(project)
    for notation, label, parent, extra in CONCEPTS:
        data = {"prefLabel": {"de": label}, **extra, **({"broader": {"ref": parent}} if parent else {})}
        service.create("skos:Concept", notation, data)
    service.deprecate("ALTKNS")
    ReleaseService().create(project, "1")  # other projects see released concepts only (WP-097)
    return VocabularySourceService.ensure_internal(project)


@pytest.fixture
def sources(world, settings):
    settings.BASE_URI = NS
    users, projects = world
    return users, projects, {v: fill(p) for v, p in projects.items()}


def adapter(source, user=None):
    return VocabularySourceService(user).adapter(source.pk)


def labels(refs) -> list[str]:
    return [ref.labels["de"] for ref in refs]


# --- lifecycle --------------------------------------------------------------------------
class TestInternalSource:
    def test_created_for_vocabulary_projects_only_and_deleted_with_them(self, world):
        users, _ = world
        service = ProjectService(users["other"])
        vocabulary = service.create({"slug": "voc-new", "kind": "vocabulary", "title": {"en": "v"}})
        ontology = service.create({"slug": "onto-new", "kind": "ontology", "title": {"en": "o"}})
        assert vocabulary.source.kind == "internal" and not VocabularySource.objects.filter(project=ontology).exists()
        source_id = vocabulary.source.pk
        vocabulary.delete()
        assert not VocabularySource.objects.filter(pk=source_id).exists()

    def test_describe_reads_from_the_project(self, sources):
        _, projects, srcs = sources
        projects["public"].title = {"en": "renamed"}
        projects["public"].save()
        described = VocabularySourceService.describe(VocabularySource.objects.get(pk=srcs["public"].pk))
        assert described["title"] == {"en": "renamed"} and described["scheme_uri"] == f"{NS}public-vocab"
        assert "branch_search" in described["capabilities"]


# --- adapter ----------------------------------------------------------------------------
class TestInternalAdapter:
    def test_substring_inside_compounds(self, sources):
        _, _, srcs = sources
        assert labels(adapter(srcs["public"]).search("schaden", [], "de", 10))[:2] == [
            "Schaden",
            "Feuchtigkeitsschaden",
        ]

    def test_fuzzy_match_with_a_typo(self, sources):
        _, _, srcs = sources
        assert labels(adapter(srcs["public"]).search("Korosion", [], "de", 10))[0] == "Korrosion"

    def test_alt_labels_match_and_deprecated_concepts_are_not_offered(self, sources):
        _, _, srcs = sources
        a = adapter(srcs["public"])
        assert labels(a.search("Nässe", [], "de", 10)) == ["Feuchtigkeitsschaden"]
        assert "Korrosionsschaden alt" not in labels(a.search("Korrosionsschaden", [], "de", 10))

    def test_branch_restriction(self, sources):
        _, projects, srcs = sources
        a = adapter(srcs["public"])
        branch = [uri(projects["public"], "KRRSN2")]
        assert labels(a.search("korrosion", branch, "de", 10)) == ["Korrosion", "Lochkorrosion"]
        assert a.search("Eisen", branch, "de", 10) == []

    def test_tree_path_and_get(self, sources):
        _, projects, srcs = sources
        a, p = adapter(srcs["public"]), projects["public"]
        roots = a.roots("de")
        assert labels(roots) == ["Material", "Schaden"] and all(r.has_children for r in roots)
        assert labels(a.children(uri(p, "SCHADN"), "de")) == ["Feuchtigkeitsschaden", "Korrosion"]
        assert labels(a.ancestors(uri(p, "LCHKRS"))) == ["Schaden", "Korrosion"]
        concept = a.get(uri(p, "LCHKRS"))
        assert (concept.notation, concept.scheme, concept.has_children) == ("LCHKRS", f"{NS}public-vocab", False)


# --- API and permissions (Q29) --------------------------------------------------------------
class TestApi:
    @pytest.mark.parametrize("actor", ACTORS)
    @pytest.mark.parametrize("visibility", ["private", "public"])
    def test_search_follows_project_visibility(self, sources, actor, visibility):
        users, _, srcs = sources
        response = client_for(actor, users).get(f"/api/sources/{srcs[visibility].pk}/search", {"q": "Korrosion"})
        assert response.status_code == expected_view(actor, visibility)
        if response.status_code == 200:
            assert response.json()[0]["labels"] == {"de": "Korrosion"}

    @pytest.mark.parametrize(
        "actor,expected", [("anonymous", {"public"}), ("other", {"public"}), ("viewer", {"public", "private"})]
    )
    def test_list_shows_usable_sources_only(self, sources, actor, expected):
        users, _, srcs = sources
        VocabularySource.objects.create(
            kind="internal",
            project=Project.objects.create(slug="off", kind="vocabulary", title={"en": "off"}, visibility="public"),
            enabled=False,
        )
        ids = {s["id"] for s in client_for(actor, users).get("/api/sources").json()}
        assert ids == {srcs[v].pk for v in expected}

    def test_remote_sources_only_for_logged_in_users(self, sources):
        users, _, _ = sources
        remote = VocabularySource.objects.create(
            kind="jskos", endpoint="https://api.dante.gbv.de/", title={"en": "DANTE"}
        )
        assert client_for("anonymous", users).get(f"/api/sources/{remote.pk}/roots").status_code == 404
        assert remote.pk in {s["id"] for s in client_for("other", users).get("/api/sources").json()}

    def test_tree_endpoints_and_validation(self, sources):
        users, projects, srcs = sources
        client, base, p = client_for("anonymous", users), f"/api/sources/{srcs['public'].pk}", projects["public"]
        assert [r["notation"] for r in client.get(f"{base}/roots").json()] == ["MATERL", "SCHADN"]
        assert client.get(f"{base}/children", {"uri": uri(p, "KRRSN2")}).json()[0]["notation"] == "LCHKRS"
        assert [r["notation"] for r in client.get(f"{base}/ancestors", {"uri": uri(p, "LCHKRS")}).json()] == [
            "SCHADN",
            "KRRSN2",
        ]
        assert client.get(f"{base}/concept", {"uri": uri(p, "ESENXX")}).json()["labels"] == {"de": "Eisen"}
        assert client.get(f"{base}/concept", {"uri": "https://example.org/nope"}).status_code == 404
        assert client.get(f"{base}/search", {"q": "Eisen", "scheme": "https://example.org/other"}).json() == []
        assert client.get(f"{base}/search", {"q": "Eisen", "roots": "javascript:alert(1)"}).status_code == 422
        assert client.get(f"{base}/search", {"q": ""}).status_code == 422


# --- bindings (ADR-0017: warnings, never errors) ----------------------------------------------
class TestBindingChecker:
    def binding(self, source, project, roots=(), **extra):
        return {
            "source": source.pk,
            "scheme": f"{NS}{project.slug}",
            "roots": [uri(project, r) for r in roots],
            **extra,
        }

    def test_value_outside_the_branch_is_a_warning(self, sources):
        _, projects, srcs = sources
        p, checker = projects["public"], BindingChecker()
        binding = [self.binding(srcs["public"], p, roots=["SCHADN"])]
        assert checker.check("damage", {"uri": uri(p, "LCHKRS")}, binding) == []
        assert checker.check("damage", {"uri": uri(p, "ESENXX")}, binding) == [
            {"path": "damage", "level": "warning", "code": "binding.outside", "message": "issues.binding_outside"}
        ]
        assert (
            checker.check("damage", {"uri": "https://example.org/elsewhere"}, binding)[0]["code"] == "binding.outside"
        )

    def test_whole_scheme_and_leaf_selection(self, sources):
        _, projects, srcs = sources
        p, checker = projects["public"], BindingChecker()
        assert checker.check("x", {"uri": uri(p, "ESENXX")}, [self.binding(srcs["public"], p)]) == []
        leaf_only = [self.binding(srcs["public"], p, select="leaf")]
        assert checker.check("x", {"uri": uri(p, "KRRSN2")}, leaf_only) and not checker.check(
            "x", {"uri": uri(p, "LCHKRS")}, leaf_only
        )

    def test_a_binding_never_grants_access(self, sources):
        users, projects, srcs = sources
        p = projects["private"]
        binding = [self.binding(srcs["private"], p)]
        assert BindingChecker(users["viewer"]).check("x", {"uri": uri(p, "ESENXX")}, binding) == []
        assert BindingChecker(users["other"]).check("x", {"uri": uri(p, "ESENXX")}, binding)  # cannot be verified

    def test_the_check_uses_the_term_class_default_unless_the_field_has_own_bindings(self, sources):  # WP-158
        _, projects, srcs = sources
        p, term = projects["public"], "https://example.org/onto/Material"

        def concept(prop: str, **extra) -> dict:
            path = [{"property": "https://example.org/onto/" + prop}]
            return {"path": path, "value_kind": "concept", "widget": "picker", "target_class": term, **extra}

        form = {
            "fields": [concept("damage"), concept("material", bindings=[self.binding(srcs["public"], p, ["MATERL"])])],
            "vocabulary_defaults": [{"term_class": term, "bindings": [self.binding(srcs["public"], p, ["SCHADN"])]}],
        }
        validator = RecordValidator(effective_fields(form), set())
        iron = {"uri": uri(p, "ESENXX")}
        issues = validator.check({"damage": iron, "material": iron})
        assert [(i["path"], i["code"]) for i in issues] == [("/damage", "binding.outside")]


def test_seed_thesaurus_search_speed_and_full_path(db):
    """Acceptance: search < 100 ms locally; ancestors of the deepest concept return the full path."""
    from django.core.management import call_command

    call_command("seed_vocabulary", "../fixtures/seeds/conservationthesaurus.ttl", slug="thesaurus")
    with connection.cursor() as cursor:  # fresh rows without statistics can pick a plan that never ends (Q101)
        cursor.execute("ANALYZE core_resource, core_resourcelink, core_release")
    project = Project.objects.get(slug="thesaurus")
    source = adapter(project.source)
    source.search("Korrosion", [], "de", 20)  # warm up
    start = time.perf_counter()
    results = source.search("Korrosion", [], "de", 20)
    assert results and time.perf_counter() - start < 0.1
    graph = GraphService(BROADER)
    deepest = max(Resource.objects.filter(project=project, type=CONCEPT), key=lambda r: len(graph.ancestor_ids(r)))
    path = source.ancestors(deepest.local_id)
    assert len(path) == len(graph.ancestor_ids(deepest)) >= 5
    assert path[0].uri in {top.uri for top in source.roots("de")}  # starts at a top concept
