"""WP-111 (ADR-0024, ADR-0025 B4): resource writes carry their base version; other projects link to and browse released content only
(Q81, Q82)."""
import pytest

from core.models import Resource, ResourceLink
from core.services.releases import ReleaseService
from core.services.resources import ResourceService
from core.services.sources.service import VocabularySourceService
from core.testing import call, client_for
from core.tests_released_concepts import concept, vocab  # noqa: F401 - pytest fixture

ITEM = "/api/projects/thes/resources/item?local_id={}"
DEPRECATE = "/api/projects/thes/resources/item/deprecate?local_id={}"
CLOSE = "http://www.w3.org/2004/02/skos/core#closeMatch"


@pytest.fixture
def team(vocab):  # noqa: F811
    users, project, service = vocab
    for name in ("editor", "viewer", "contributor"):
        project.memberships.create(user=users[name], role=name)
    return users, project, service


def read(client, local_id: str) -> dict:
    return call(client, "get", ITEM.format(local_id)).json()


def links(project, local_id: str) -> set[tuple[str, int | None, str]]:
    return set(ResourceLink.objects.filter(source__project=project, source__local_id=local_id)
               .values_list("property", "target_id", "target_uri"))


class TestBaseVersion:
    def test_put_with_the_version_read_succeeds_and_a_stale_one_is_refused(self, vocab):  # noqa: F811
        users, project, _ = vocab
        client = client_for("owner", users)
        read_at = read(client, "KRRSNX")["updated_at"]
        first = call(client, "put", ITEM.format("KRRSNX"), {"data": {"prefLabel": {"de": "Korrosion 2"}, "broader": {"ref": "RSTXXX"}},
                                                             "updated_at": read_at})
        assert first.status_code == 200, first.content
        before = links(project, "KRRSNX")
        stale = call(client, "put", ITEM.format("KRRSNX"), {"data": {"prefLabel": {"de": "Korrosion 3"}}, "updated_at": read_at})
        assert stale.status_code == 409
        body = stale.json()
        assert body["code"] == "resource.stale"
        assert body["current"]["data"]["prefLabel"] == {"de": "Korrosion 2"}
        assert body["current"]["updated_at"] == first.json()["updated_at"]
        assert Resource.objects.get(project=project, local_id="KRRSNX").data["prefLabel"] == {"de": "Korrosion 2"}
        assert links(project, "KRRSNX") == before  # refused before the links were rewritten

    def test_stale_deprecate_is_refused_and_keeps_the_status(self, team):
        users, project, service = team
        client = client_for("editor", users)
        read_at = read(client, "RSTXXX")["updated_at"]
        service.update("RSTXXX", {"prefLabel": {"de": "Rostbildung"}})
        stale = call(client, "post", DEPRECATE.format("RSTXXX"), {"updated_at": read_at})
        assert stale.status_code == 409 and stale.json()["code"] == "resource.stale"
        assert Resource.objects.get(project=project, local_id="RSTXXX").status == Resource.Status.ACTIVE
        fresh = call(client, "post", DEPRECATE.format("RSTXXX"), {"updated_at": read(client, "RSTXXX")["updated_at"]})
        assert fresh.status_code == 200 and fresh.json()["status"] == "deprecated"

    @pytest.mark.parametrize("method,url,body", [("put", ITEM, {"data": {"prefLabel": {"de": "x"}}}), ("post", DEPRECATE, {})])
    def test_the_base_version_is_required(self, vocab, method, url, body):  # noqa: F811
        users, _, _ = vocab
        assert call(client_for("owner", users), method, url.format("RSTXXX"), body).status_code == 422

    @pytest.mark.parametrize("actor,status", [("editor", 200), ("viewer", 403), ("contributor", 403), ("other", 403),
                                              ("anonymous", 401)])
    def test_permissions_hold_with_a_fresh_base(self, team, actor, status):
        users, _, _ = team
        read_at = read(client_for("owner", users), "RSTXXX")["updated_at"]
        put = call(client_for(actor, users), "put", ITEM.format("RSTXXX"), {"data": {"prefLabel": {"de": "x"}}, "updated_at": read_at})
        assert put.status_code == status


class TestOtherProjectsSeeReleasedContent:
    def test_a_link_to_an_unreleased_concept_of_another_project_resolves_after_its_release(self, world, vocab):  # noqa: F811
        users, thes, _ = vocab
        _, projects = world
        mine = ResourceService(projects["public"], users["owner"])
        value = {"prefLabel": {"de": "Mein"}, "closeMatch": [{"uri": concept("RSTXXX")}]}
        mine.create("skos:Concept", "MNXXXX", value)
        assert links(projects["public"], "MNXXXX") == {(CLOSE, None, concept("RSTXXX"))}
        ReleaseService(users["owner"]).create(thes, "1")
        mine.update("MNXXXX", value)
        target = Resource.objects.get(project=thes, local_id="RSTXXX")
        assert links(projects["public"], "MNXXXX") == {(CLOSE, target.pk, concept("RSTXXX"))}

    def test_the_defining_project_links_its_own_unreleased_concepts(self, vocab):  # noqa: F811
        users, thes, service = vocab
        service.create("skos:Concept", "LCHKRS", {"prefLabel": {"de": "Loch"}, "closeMatch": [{"uri": concept("RSTXXX")}]})
        ResourceService(thes, users["owner"]).bulk_create(
            [("skos:Concept", "PTTNGX", {"prefLabel": {"de": "Pitting"}, "closeMatch": [{"uri": concept("RSTXXX")}]})])
        rost = Resource.objects.get(project=thes, local_id="RSTXXX").pk
        assert links(thes, "LCHKRS") == links(thes, "PTTNGX") == {(CLOSE, rost, concept("RSTXXX"))}

    def test_a_released_concept_under_an_unreleased_parent_is_a_root_for_others(self, vocab):  # noqa: F811
        users, thes, service = vocab
        ReleaseService(users["owner"]).create(thes, "1")
        service.create("skos:Concept", "MTLLXX", {"prefLabel": {"de": "Metall"}})
        service.update("RSTXXX", {"prefLabel": {"de": "Rost"}, "broader": {"ref": "MTLLXX"}})
        adapter = VocabularySourceService(users["other"]).adapter(thes.source.pk)
        roots = adapter.roots("de")
        assert [ref.labels["de"] for ref in roots] == ["Rost"]
        assert roots[0].has_children is True  # KRRSNX is released

    def test_unreleased_children_are_not_hinted_at(self, vocab):  # noqa: F811
        users, thes, service = vocab
        ReleaseService(users["owner"]).create(thes, "1")
        service.create("skos:Concept", "LCHKRS", {"prefLabel": {"de": "Loch"}, "broader": {"ref": "KRRSNX"}})
        adapter = VocabularySourceService(users["other"]).adapter(thes.source.pk)
        assert adapter.get(concept("KRRSNX")).has_children is False
