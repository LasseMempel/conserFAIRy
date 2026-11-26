"""WP-011: validation, hierarchy rules, link consistency, graph traversal, bulk import; WP-146: value ↔ relation."""

import pytest

from core.models import Project, Resource, ResourceLink
from core.schemas.owl import DATATYPE_PROPERTY, OBJECT_PROPERTY
from core.schemas.registry import expand, registry
from core.schemas.skos import BROADER, CONCEPT
from core.services.errors import Conflict, Invalid
from core.services.graph import GraphService
from core.services.identifiers import UriBuilder
from core.services.releases import ReleaseService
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
    return {
        (link.property, link.target.local_id if link.target else None, link.target_uri)
        for link in ResourceLink.objects.filter(source=resource).select_related("target")
    }


class TestValidation:
    @pytest.mark.parametrize(
        "data,fragment",
        [
            ({}, "prefLabel"),
            ({"prefLabel": {"de": ""}}, "at least one language"),
            ({"prefLabel": "Metall"}, "prefLabel"),
            ({"prefLabel": {"german": "Metall"}}, "invalid language tag"),
            ({"prefLabel": {"de": "x"}, "altLabel": {"de": "not a list"}}, "altLabel"),
            ({"prefLabel": {"de": "x"}, "narrower": [{"ref": "AAAAAA"}]}, "narrower"),
            ({"prefLabel": {"de": "x"}, "seeAlso": ["javascript:alert(1)"]}, "seeAlso"),
            ({"prefLabel": {"de": "x"}, "broader": {"ref": "a", "uri": "https://x.org/a"}}, "exactly one"),
            ({"prefLabel": {"de": "bad\x00char"}}, "control characters"),
        ],
    )
    def test_invalid_data_is_rejected_with_a_clear_message(self, service, data, fragment):
        with pytest.raises(Invalid) as exc:
            service.create("skos:Concept", "CCCCC2", data)
        assert any(fragment in error for error in exc.value.errors) or fragment in exc.value.message

    def test_unknown_type_is_rejected(self, service):
        with pytest.raises(Invalid, match="unknown resource type"):
            service.create("ex:Thing", "c1", concept("x"))

    def test_data_is_stored_normalized(self, service):
        resource = service.create("skos:Concept", "CCCCC2", concept("Metall", altLabel={"de": ["A"]}))
        assert resource.data == {"prefLabel": {"de": "Metall"}, "altLabel": {"de": ["A"]}}
        assert resource.type == CONCEPT


class TestHierarchy:
    def test_missing_parent_is_rejected(self, service):
        with pytest.raises(Invalid) as exc:
            service.create("skos:Concept", "CCCCC2", concept("x", broader={"ref": "nope"}))
        assert "no resource 'nope'" in exc.value.errors[0]

    def test_parent_from_another_project_is_rejected(self, service, db):
        other = Project.objects.create(slug="other", kind="vocabulary", title={"en": "o"})
        ResourceService(other).create("skos:Concept", "PPPPPP", concept("p"))
        with pytest.raises(Invalid):
            service.create("skos:Concept", "CCCCC2", concept("x", broader={"ref": "PPPPPP"}))
        with pytest.raises(Invalid, match="Invalid references"):
            service.create("skos:Concept", "CCCCC3", concept("x", broader={"uri": "https://example.org/p"}))

    def test_cycle_is_rejected_on_update(self, service):
        service.create("skos:Concept", "AAAAAA", concept("a"))
        service.create("skos:Concept", "BBBBBB", concept("b", broader={"ref": "AAAAAA"}))
        service.create("skos:Concept", "CCCCCC", concept("c", broader={"ref": "BBBBBB"}))
        with pytest.raises(Invalid) as exc:
            service.update("AAAAAA", concept("a", broader={"ref": "CCCCCC"}))
        assert "cycle" in exc.value.errors[0]
        assert "broader" not in Resource.objects.get(local_id="AAAAAA").data

    def test_self_parent_is_rejected(self, service):
        with pytest.raises(Invalid, match="hierarchy"):
            service.create("skos:Concept", "AAAAAA", concept("a", broader={"ref": "AAAAAA"}))


class TestLinks:
    """ResourceLink rows must always mirror the references in data."""

    @pytest.fixture
    def base(self, service):
        service.create("skos:Concept", "AAAAAA", concept("a"))
        service.create("skos:Concept", "BBBBBB", concept("b"))
        return service

    @pytest.mark.parametrize(
        "data,expected",
        [
            (concept("c"), set()),
            (concept("c", broader={"ref": "AAAAAA"}), {(BROADER, "AAAAAA", "")}),
            (
                concept("c", broader={"ref": "AAAAAA"}, related=[{"ref": "BBBBBB"}]),
                {(BROADER, "AAAAAA", ""), (RELATED, "BBBBBB", "")},
            ),
            (
                concept("c", closeMatch=[{"uri": "http://vocab.getty.edu/aat/1"}]),
                {(CLOSE, None, "http://vocab.getty.edu/aat/1")},
            ),
        ],
    )
    def test_links_after_create_and_update(self, base, data, expected):
        created = base.create("skos:Concept", "CCCCCC", data)
        assert links_of(created) == expected
        updated = base.update("CCCCCC", concept("c", broader={"ref": "BBBBBB"}))
        assert links_of(updated) == {(BROADER, "BBBBBB", "")}

    def test_links_removed_with_resource(self, base):
        base.create("skos:Concept", "CCCCCC", concept("c", broader={"ref": "AAAAAA"}))
        base.delete("CCCCCC")
        assert not ResourceLink.objects.filter(source__local_id="CCCCCC").exists()

    def test_delete_refused_while_referenced(self, base):
        base.create("skos:Concept", "CCCCCC", concept("c", broader={"ref": "AAAAAA"}))
        with pytest.raises(Conflict) as exc:
            base.delete("AAAAAA")
        assert exc.value.errors == ["CCCCCC"]

    def test_uri_reference_resolves_to_unique_resource_of_another_project(self, base, db):
        frozen = Project.objects.create(
            slug="getty", kind="vocabulary", origin="frozen", title={"en": "g"}, visibility="public"
        )
        ResourceService(frozen).bulk_create([("skos:Concept", "http://vocab.getty.edu/aat/1", concept("aat"))])
        created = base.create(
            "skos:Concept", "CCCCCC", concept("c", closeMatch=[{"uri": "http://vocab.getty.edu/aat/1"}])
        )
        assert links_of(created) == {(CLOSE, "http://vocab.getty.edu/aat/1", "http://vocab.getty.edu/aat/1")}


def test_writes_increment_revision(service, project):
    service.create("skos:Concept", "AAAAAA", concept("a"))
    service.update("AAAAAA", concept("a2"))
    service.deprecate("AAAAAA")
    project.refresh_from_db()
    assert project.revision == 3


class TestGraph:
    @pytest.fixture
    def chain(self, service):
        service.bulk_create(
            [
                ("skos:Concept", f"n{i}", concept(f"n{i}", **({"broader": {"ref": f"n{i - 1}"}} if i else {})))
                for i in range(5)
            ]
        )
        return GraphService(BROADER)

    def test_ancestors_descendants_children(self, chain):
        leaf, root = Resource.objects.get(local_id="n4"), Resource.objects.get(local_id="n0")
        assert [r.local_id for r in chain.ancestors(leaf)] == ["n3", "n2", "n1", "n0"]
        assert len(chain.descendant_ids(root)) == 4
        assert [r.local_id for r in chain.children(root)] == ["n1"]

    def test_project_tree(self, chain, project):
        tree = {n["local_id"]: n["parent"] for n in chain.project_tree(project, CONCEPT)}
        assert tree == {"n0": None, "n1": "n0", "n2": "n1", "n3": "n2", "n4": "n3"}

    def test_project_tree_parent_in_another_project_is_a_root(self, chain, project):
        other = Project.objects.create(slug="other", kind="vocabulary", title={"en": "other"})
        outside = Resource.objects.create(project=other, type=CONCEPT, local_id="x0", data=concept("x0"))
        ResourceLink.objects.create(source=Resource.objects.get(local_id="n0"), property=BROADER, target=outside)
        tree = {n["local_id"]: n["parent"] for n in chain.project_tree(project, CONCEPT)}
        assert tree == {"n0": None, "n1": "n0", "n2": "n1", "n3": "n2", "n4": "n3"}


class TestBulk:
    def test_parents_may_come_after_children(self, service):
        count = service.bulk_create(
            [("skos:Concept", "child", concept("c", broader={"ref": "root"})), ("skos:Concept", "root", concept("r"))]
        )
        assert count == 2
        assert links_of(Resource.objects.get(local_id="child")) == {(BROADER, "root", "")}

    def test_batch_cycle_is_rejected(self, service):
        with pytest.raises(Invalid) as exc:
            service.bulk_create(
                [
                    ("skos:Concept", "AAAAAA", concept("a", broader={"ref": "BBBBBB"})),
                    ("skos:Concept", "BBBBBB", concept("b", broader={"ref": "AAAAAA"})),
                ]
            )
        assert any("cycle" in e for e in exc.value.errors)
        assert not Resource.objects.exists()

    def test_batch_duplicates_are_rejected(self, service):
        service.create("skos:Concept", "AAAAAA", concept("a"))
        for batch in (
            [("skos:Concept", "BBBBBB", concept("b")), ("skos:Concept", "BBBBBB", concept("b2"))],
            [("skos:Concept", "AAAAAA", concept("again"))],
        ):
            with pytest.raises(Invalid) as exc:
                service.bulk_create(batch)
            assert any("duplicate" in e for e in exc.value.errors)
        assert Resource.objects.count() == 1


XSD_STRING = "http://www.w3.org/2001/XMLSchema#string"


@pytest.fixture
def onto(world):
    """An editable ontology with a class Factory and an unreleased datatype property "name" (range xsd:string)."""
    users, _ = world
    project = Project.objects.create(slug="onto", kind="ontology", title={"en": "onto"})
    service = ResourceService(project, users["owner"])
    factory = service.create("owl:Class", None, {"label": {"en": "Factory"}})
    name = service.create("owl:DatatypeProperty", None, {"label": {"en": "name"}, "range": [{"uri": XSD_STRING}]})
    return users, project, service, factory, name


class TestTypeChange:
    """WP-146 (WP-124 D4): a property in no release switches between value and relation with its new range."""

    def test_unreleased_value_becomes_a_relation_and_back(self, onto):
        _, _, service, factory, name = onto
        changed = service.update(
            name.local_id,
            {"label": {"en": "name"}, "range": [{"ref": factory.local_id}]},
            base=name.updated_at,
            type_iri="owl:ObjectProperty",
        )
        changed.refresh_from_db()
        assert changed.type == OBJECT_PROPERTY and changed.data["range"] == [{"ref": factory.local_id}]
        assert (expand("rdfs:range"), factory.local_id, "") in links_of(changed)
        back = service.update(
            name.local_id,
            {"label": {"en": "name"}, "range": [{"uri": XSD_STRING}]},
            base=changed.updated_at,
            type_iri="owl:DatatypeProperty",
        )
        back.refresh_from_db()
        assert back.type == DATATYPE_PROPERTY
        assert not any(target == factory.local_id for _, target, _ in links_of(back))  # the class link is dropped

    def test_a_property_in_any_release_keeps_its_type(self, onto):
        users, project, service, factory, name = onto
        ReleaseService(users["owner"]).create(project, "1.0")
        service.create("owl:Class", None, {"label": {"en": "later"}})
        ReleaseService(users["owner"]).create(project, "1.1")
        with pytest.raises(Conflict) as exc:
            service.update(
                name.local_id,
                {"label": {"en": "name"}, "range": [{"ref": factory.local_id}]},
                base=name.updated_at,
                type_iri="owl:ObjectProperty",
            )
        assert exc.value.code == "resource.type_released"
        name.refresh_from_db()
        assert name.type == DATATYPE_PROPERTY

    @pytest.mark.parametrize(
        "source,target",
        [("factory", "owl:ObjectProperty"), ("name", "owl:Class"), ("name", "skos:Concept"), ("name", "ex:Unknown")],
    )
    def test_other_type_changes_are_refused(self, onto, source, target):
        _, _, service, factory, name = onto
        resource = {"factory": factory, "name": name}[source]
        with pytest.raises(Conflict) as exc:
            service.update(resource.local_id, resource.data, base=resource.updated_at, type_iri=target)
        assert exc.value.code == "resource.type_fixed"
        resource.refresh_from_db()
        assert resource.type == {"factory": expand("owl:Class"), "name": DATATYPE_PROPERTY}[source]

    def test_the_same_type_is_no_change(self, onto):
        users, project, service, _, name = onto
        ReleaseService(users["owner"]).create(project, "1.0")
        updated = service.update(
            name.local_id,
            {"label": {"en": "title"}, "range": [{"uri": XSD_STRING}]},
            base=name.updated_at,
            type_iri="owl:DatatypeProperty",
        )
        assert updated.data["label"] == {"en": "title"}

    def test_a_stale_base_answers_409_before_the_type_changes(self, onto):
        _, _, service, factory, name = onto
        stale = name.updated_at
        service.update(name.local_id, {"label": {"en": "renamed"}, "range": [{"uri": XSD_STRING}]}, base=stale)
        with pytest.raises(Conflict) as exc:
            service.update(
                name.local_id,
                {"label": {"en": "name"}, "range": [{"ref": factory.local_id}]},
                base=stale,
                type_iri="owl:ObjectProperty",
            )
        assert exc.value.code == "resource.stale"
        name.refresh_from_db()
        assert name.type == DATATYPE_PROPERTY


class TestOwnAndForeign:
    """ADR-0032 § 2 (WP-206): own = inside the effective namespace; the origin does not decide it."""

    NS = "https://own.org/o/"

    @pytest.fixture
    def continued(self, db):
        project = Project.objects.create(
            slug="cont", kind="ontology", origin="continued", namespace=self.NS, title={"en": "c"}
        )
        Project.objects.create(slug="other", kind="ontology", title={"en": "o"})
        other = UriBuilder().conserfairy_namespace(Project.objects.get(slug="other")) + "K1"
        service = ResourceService(project)
        service.bulk_create(
            [
                ("owl:Class", self.NS + "Kept", {"label": {"en": "kept"}}),
                ("owl:Class", "http://xmlns.com/foaf/0.1/Person", {"label": {"en": "person"}}),
                ("owl:Class", other, {"label": {"en": "theirs"}}),
            ]
        )
        return service, other

    def test_minted_and_kept_inside_are_own_kept_outside_and_other_projects_foreign(self, continued):
        service, other = continued
        minted = service.create("owl:Class", None, {"label": {"en": "minted"}})
        assert not service._foreign(minted.local_id) and not service._foreign(self.NS + "Kept")
        assert service._foreign("http://xmlns.com/foaf/0.1/Person") and service._foreign(other)

    def test_only_own_entries_can_be_changed_or_deprecated(self, continued):
        service, other = continued
        service.update(self.NS + "Kept", {"label": {"en": "still mine"}})
        for foreign in ("http://xmlns.com/foaf/0.1/Person", other):
            with pytest.raises(Conflict) as exc:
                service.update(foreign, {"label": {"en": "changed"}})
            assert exc.value.code == "resource.reused_read_only"
            with pytest.raises(Conflict) as exc:
                service.deprecate(foreign)
            assert exc.value.code == "resource.reused_not_deprecated"


def test_registry_is_complete():
    props = registry.properties(CONCEPT)
    names = {p.name for p in props}
    assert {"prefLabel", "broader", "narrower", "inScheme"} <= names
    assert all(p.iri.startswith("http") for p in props)
    assert next(p for p in props if p.name == "prefLabel").csv_header == "prefLabel@{lang}"
    assert next(p for p in props if p.name == "narrower").derived
