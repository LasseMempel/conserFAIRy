"""WP-097 (ADR-0025 B4, B6): other projects see the current vocabulary, limited to concepts in its latest release."""
import pytest

from core.models import Project
from core.services.errors import NotFound
from core.services.projects import ProjectService
from core.services.releases import ReleaseService
from core.services.resources import ResourceService
from core.services.sources.bindings import BindingChecker
from core.services.sources.service import VocabularySourceService
from core.testing import client_for

NS = "https://www.w3id.org/conserfairy/"


@pytest.fixture
def vocab(world, settings):
    settings.BASE_URI = NS
    users, _ = world
    project = ProjectService(users["owner"]).create({"slug": "thes", "kind": "vocabulary", "title": {"en": "Thesaurus"},
                                                     "visibility": "public"})
    service = ResourceService(project, users["owner"])
    service.create("skos:Concept", "RSTXXX", {"prefLabel": {"de": "Rost"}})
    service.create("skos:Concept", "KRRSNX", {"prefLabel": {"de": "Korrosion"}, "broader": {"ref": "RSTXXX"}})
    return users, project, service


def search(project: Project, q: str, user=None) -> list[str]:
    adapter = VocabularySourceService(user).adapter(project.source.pk)
    return [ref.labels["de"] for ref in adapter.search(q, [], "de", 20)]


def concept(notation: str) -> str:
    return f"{NS}thes/{notation}"


class TestOffered:
    def test_a_vocabulary_without_release_offers_nothing_and_says_so(self, vocab):
        users, project, _ = vocab
        assert search(project, "rost") == []
        assert VocabularySourceService(users["other"]).adapter(project.source.pk).roots("de") == []
        described = VocabularySourceService.describe(VocabularySourceService(users["other"]).get(project.source.pk))
        assert described["published"] is False

    def test_concepts_added_after_the_release_appear_with_the_next_one(self, vocab):
        users, project, service = vocab
        ReleaseService(users["owner"]).create(project, "1")
        service.create("skos:Concept", "LCHKRS", {"prefLabel": {"de": "Lochkorrosion"}, "broader": {"ref": "KRRSNX"}})
        assert search(project, "korrosion") == ["Korrosion"]
        with pytest.raises(NotFound):
            VocabularySourceService().adapter(project.source.pk).get(concept("LCHKRS"))
        assert VocabularySourceService().adapter(project.source.pk).children(concept("KRRSNX"), "de") == []
        ReleaseService(users["owner"]).create(project, "2")
        assert sorted(search(project, "korrosion")) == ["Korrosion", "Lochkorrosion"]

    def test_labels_and_status_are_current(self, vocab):
        users, project, service = vocab
        ReleaseService(users["owner"]).create(project, "1")
        service.update("RSTXXX", {"prefLabel": {"de": "Rostbildung"}})
        assert search(project, "rost") == ["Rostbildung"]
        service.deprecate("KRRSNX")
        assert search(project, "korrosion") == []  # deprecated: not offered for new values
        assert VocabularySourceService().adapter(project.source.pk).get(concept("KRRSNX")).labels == {"de": "Korrosion"}

    def test_api_lists_the_published_flag(self, vocab):
        users, project, _ = vocab
        flag = lambda: next(s for s in client_for("anonymous", users).get("/api/sources").json()  # noqa: E731
                            if s["project"] == "thes")["published"]
        assert flag() is False
        ReleaseService(users["owner"]).create(project, "1")
        assert flag() is True


class TestBindings:
    def test_a_value_outside_the_latest_release_gets_the_warning(self, vocab):
        users, project, service = vocab
        ReleaseService(users["owner"]).create(project, "1")
        service.create("skos:Concept", "NEUXXX", {"prefLabel": {"de": "Neu"}})
        binding = [{"source": project.source.pk, "scheme": f"{NS}thes", "roots": [], "select": "any"}]
        assert BindingChecker().check("damage", {"uri": concept("RSTXXX")}, binding) == []
        assert [i["code"] for i in BindingChecker().check("damage", {"uri": concept("NEUXXX")}, binding)] == ["binding.outside"]

    def test_by_scheme_prefers_a_published_copy(self, vocab):
        users, _, _ = vocab
        create = ProjectService(users["owner"]).create
        draft = create({"slug": "thes0", "kind": "vocabulary", "title": {"en": "Draft"}, "visibility": "public",
                        "uri": "https://example.org/scheme"})
        published = create({"slug": "thes2", "kind": "vocabulary", "title": {"en": "Copy"}, "visibility": "public",
                            "uri": "https://example.org/scheme"})
        assert VocabularySourceService().by_scheme("https://example.org/scheme").project == draft  # oldest first
        ReleaseService(users["owner"]).create(published, "1")
        assert VocabularySourceService().by_scheme("https://example.org/scheme").project == published
