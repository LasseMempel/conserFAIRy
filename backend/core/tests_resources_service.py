"""WP-011: validation, hierarchy rules, link consistency, graph traversal, bulk import."""
import pytest

from core.models import Project, Resource, ResourceLink
from core.schemas.registry import expand, registry
from core.schemas.skos import BROADER, CONCEPT
from core.services.errors import Conflict, Invalid
from core.services.graph import GraphService
from core.services.resources import ResourceService

RELATED = expand("skos:related")
CLOSE = expand("skos:closeMatch")


@pytest.fixture
def project(db):
    return Project.objects.create(slug="voc", kind="vocabulary", title={"en": "voc"})


@pytest.fixture
def service(project):
    return ResourceService(project)


def concept(label: str, **extra) -> dict:
    return {"prefLabel": {"de": label}, **extra}


def links_of(resource: Resource) -> set[tuple[str, str | None, str]]:
    return {(link.property, link.target.local_id if link.target else None, link.target_uri)
            for link in ResourceLink.objects.filter(source=resource).select_related("target")}


class TestValidation:
    @pytest.mark.parametrize("data,fragment", [
        ({}, "prefLabel"),
        ({"prefLabel": {"de": ""}}, "at least one language"),
        ({"prefLabel": "Metall"}, "prefLabel"),
        ({"prefLabel": {"german": "Metall"}}, "invalid language tag"),
        ({"prefLabel": {"de": "x"}, "altLabel": {"de": "not a list"}}, "altLabel"),
        ({"prefLabel": {"de": "x"}, "narrower": [{"ref": "a"}]}, "narrower"),
        ({"prefLabel": {"de": "x"}, "seeAlso": ["javascript:alert(1)"]}, "seeAlso"),
        ({"prefLabel": {"de": "x"}, "broader": {"ref": "a", "uri": "https://x.org/a"}}, "exactly one"),
        ({"prefLabel": {"de": "bad\x00char"}}, "control characters"),
    ])
    def test_invalid_data_is_rejected_with_a_clear_message(self, service, data, fragment):
        with pytest.raises(Invalid) as exc:
            service.create("skos:Concept", "c1", data)
        assert any(fragment in error for error in exc.value.errors) or fragment in exc.value.message

    def test_unknown_type_is_rejected(self, service):
        with pytest.raises(Invalid, match="unknown resource type"):
            service.create("ex:Thing", "c1", concept("x"))

    def test_data_is_stored_normalized(self, service):
        resource = service.create("skos:Concept", "c1", concept("Metall", altLabel={"de": ["A"]}))
        assert resource.data == {"prefLabel": {"de": "Metall"}, "altLabel": {"de": ["A"]}}
        assert resource.type == CONCEPT


class TestHierarchy:
    def test_missing_parent_is_rejected(self, service):
        with pytest.raises(Invalid) as exc:
            service.create("skos:Concept", "c1", concept("x", broader={"ref": "nope"}))
        assert "no resource 'nope'" in exc.value.errors[0]

    def test_parent_from_another_project_is_rejected(self, service, db):
        other = Project.objects.create(slug="other", kind="vocabulary", title={"en": "o"})
        ResourceService(other).create("skos:Concept", "p", concept("p"))
        with pytest.raises(Invalid):
            service.create("skos:Concept", "c1", concept("x", broader={"ref": "p"}))
        with pytest.raises(Invalid, match="Invalid references"):
            service.create("skos:Concept", "c2", concept("x", broader={"uri": "https://example.org/p"}))

    def test_cycle_is_rejected_on_update(self, service):
        service.create("skos:Concept", "a", concept("a"))
        service.create("skos:Concept", "b", concept("b", broader={"ref": "a"}))
        service.create("skos:Concept", "c", concept("c", broader={"ref": "b"}))
        with pytest.raises(Invalid) as exc:
            service.update("a", concept("a", broader={"ref": "c"}))
        assert "cycle" in exc.value.errors[0]
        assert "broader" not in Resource.objects.get(local_id="a").data

    def test_self_parent_is_rejected(self, service):
        with pytest.raises(Invalid, match="hierarchy"):
            service.create("skos:Concept", "a", concept("a", broader={"ref": "a"}))


class TestLinks:
    """ResourceLink rows must always mirror the references in data."""

    @pytest.fixture
    def base(self, service):
        service.create("skos:Concept", "a", concept("a"))
        service.create("skos:Concept", "b", concept("b"))
        return service

    @pytest.mark.parametrize("data,expected", [
        (concept("c"), set()),
        (concept("c", broader={"ref": "a"}), {(BROADER, "a", "")}),
        (concept("c", broader={"ref": "a"}, related=[{"ref": "b"}]), {(BROADER, "a", ""), (RELATED, "b", "")}),
        (concept("c", closeMatch=[{"uri": "http://vocab.getty.edu/aat/1"}]), {(CLOSE, None, "http://vocab.getty.edu/aat/1")}),
    ])
    def test_links_after_create_and_update(self, base, data, expected):
        created = base.create("skos:Concept", "c", data)
        assert links_of(created) == expected
        updated = base.update("c", concept("c", broader={"ref": "b"}))
        assert links_of(updated) == {(BROADER, "b", "")}

    def test_links_removed_with_resource(self, base):
        base.create("skos:Concept", "c", concept("c", broader={"ref": "a"}))
        base.delete("c")
        assert not ResourceLink.objects.filter(source__local_id="c").exists()

    def test_delete_refused_while_referenced(self, base):
        base.create("skos:Concept", "c", concept("c", broader={"ref": "a"}))
        with pytest.raises(Conflict) as exc:
            base.delete("a")
        assert exc.value.errors == ["c"]

    def test_uri_reference_resolves_to_unique_resource_of_another_project(self, base, db):
        uploaded = Project.objects.create(slug="getty", kind="vocabulary", origin="uploaded", title={"en": "g"})
        ResourceService(uploaded).create("skos:Concept", "http://vocab.getty.edu/aat/1", concept("aat"))
        created = base.create("skos:Concept", "c", concept("c", closeMatch=[{"uri": "http://vocab.getty.edu/aat/1"}]))
        assert links_of(created) == {(CLOSE, "http://vocab.getty.edu/aat/1", "http://vocab.getty.edu/aat/1")}


def test_writes_increment_revision(service, project):
    service.create("skos:Concept", "a", concept("a"))
    service.update("a", concept("a2"))
    service.deprecate("a")
    project.refresh_from_db()
    assert project.revision == 3


class TestGraph:
    @pytest.fixture
    def chain(self, service):
        service.bulk_create([("skos:Concept", f"n{i}", concept(f"n{i}", **({"broader": {"ref": f"n{i - 1}"}} if i else {})))
                             for i in range(5)])
        return GraphService(BROADER)

    def test_ancestors_descendants_children(self, chain):
        leaf, root = Resource.objects.get(local_id="n4"), Resource.objects.get(local_id="n0")
        assert [r.local_id for r in chain.ancestors(leaf)] == ["n3", "n2", "n1", "n0"]
        assert len(chain.descendant_ids(root)) == 4
        assert [r.local_id for r in chain.children(root)] == ["n1"]

    def test_project_tree(self, chain, project):
        tree = {n["local_id"]: n["parent"] for n in chain.project_tree(project, CONCEPT)}
        assert tree == {"n0": None, "n1": "n0", "n2": "n1", "n3": "n2", "n4": "n3"}


class TestBulk:
    def test_parents_may_come_after_children(self, service):
        count = service.bulk_create([("skos:Concept", "child", concept("c", broader={"ref": "root"})),
                                     ("skos:Concept", "root", concept("r"))])
        assert count == 2
        assert links_of(Resource.objects.get(local_id="child")) == {(BROADER, "root", "")}

    def test_batch_cycle_is_rejected(self, service):
        with pytest.raises(Invalid) as exc:
            service.bulk_create([("skos:Concept", "a", concept("a", broader={"ref": "b"})),
                                 ("skos:Concept", "b", concept("b", broader={"ref": "a"}))])
        assert any("cycle" in e for e in exc.value.errors)
        assert not Resource.objects.exists()

    def test_batch_duplicates_are_rejected(self, service):
        service.create("skos:Concept", "a", concept("a"))
        for batch in ([("skos:Concept", "b", concept("b")), ("skos:Concept", "b", concept("b2"))],
                      [("skos:Concept", "a", concept("again"))]):
            with pytest.raises(Invalid) as exc:
                service.bulk_create(batch)
            assert any("duplicate" in e for e in exc.value.errors)
        assert Resource.objects.count() == 1


def test_registry_is_complete():
    props = registry.properties(CONCEPT)
    names = {p.name for p in props}
    assert {"prefLabel", "broader", "narrower", "inScheme"} <= names
    assert all(p.iri.startswith("http") for p in props)
    assert next(p for p in props if p.name == "prefLabel").csv_header == "prefLabel@{lang}"
    assert next(p for p in props if p.name == "narrower").derived
