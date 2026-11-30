"""WP-189: deprecate with an optional replacement, the same for every kind; a replacement inherits the project's own links
(ADR-0031 § 4–6); the record deprecate route; project slugs fixed at creation."""

import pytest

from core.api import api
from core.models import Project, Resource, ResourceLink
from core.schemas.skos import BROADER
from core.services.errors import Conflict, Invalid
from core.services.graph import GraphService
from core.services.identifiers import UriBuilder
from core.services.profiles import ProfileService
from core.services.projects import ProjectService
from core.services.records import RecordService
from core.services.releases import ReleaseService
from core.services.resources import ResourceService
from core.testing import call, client_for
from core.testing.records import BACK_KEY, INT, LIST_KEY, OBJ, WRITERS

URL = "/api/projects/things/records"


@pytest.fixture(autouse=True)
def _offline(no_network):
    """Parsers never fetch (ADR-0018)."""


def records(things, actor="editor") -> RecordService:
    users, doc = things
    doc.refresh_from_db()
    return RecordService(doc, users[actor])


def targets(resource: Resource) -> set[str]:
    return set(
        ResourceLink.objects.filter(source=resource, target__isnull=False).values_list("target__local_id", flat=True)
    )


def warned(record: Resource) -> bool:
    record.refresh_from_db()
    return any(i["path"] == f"/{LIST_KEY}" and i["level"] == "violation" for i in record.issues)


class TestConcepts:
    def test_narrower_terms_move_under_the_replacement(self, vocab):
        _, project, service = vocab
        new = service.create("skos:Concept", "RSTNEW", {"prefLabel": {"de": "Rost (neu)"}})
        old = service.get("RSTXXX")
        service.deprecate("RSTXXX", {"ref": "RSTNEW"}, base=old.updated_at)
        child = service.get("KRRSNX")
        assert child.data["broader"] == {"ref": "RSTNEW"} and targets(child) == {"RSTNEW"}
        assert [r.local_id for r in GraphService(BROADER).children(new)] == ["KRRSNX"]
        assert service.get("RSTXXX").replaced_by == {"ref": "RSTNEW"}

    def test_a_uri_replacement_or_none_moves_nothing(self, vocab):
        _, _, service = vocab
        service.deprecate("RSTXXX", {"uri": "https://example.org/rust"})
        assert service.get("KRRSNX").data["broader"] == {"ref": "RSTXXX"}

    def test_a_related_list_naming_both_keeps_the_replacement_once(self, vocab):
        _, _, service = vocab
        service.create("skos:Concept", "RSTNEW", {"prefLabel": {"de": "Neu"}})
        service.create(
            "skos:Concept", "RLTDXX", {"prefLabel": {"de": "R"}, "related": [{"ref": "RSTXXX"}, {"ref": "RSTNEW"}]}
        )
        service.deprecate("RSTXXX", {"ref": "RSTNEW"})
        assert service.get("RLTDXX").data["related"] == [{"ref": "RSTNEW"}]

    def test_a_narrower_replacement_keeps_its_own_link(self, vocab):
        """It would otherwise become its own parent."""
        _, _, service = vocab
        service.deprecate("RSTXXX", {"ref": "KRRSNX"})
        assert service.get("KRRSNX").data["broader"] == {"ref": "RSTXXX"}

    def test_a_cycle_through_the_replacement_rolls_everything_back(self, vocab):
        _, _, service = vocab
        service.create("skos:Concept", "GRNDCH", {"prefLabel": {"de": "Enkel"}, "broader": {"ref": "KRRSNX"}})
        with pytest.raises(Invalid) as exc:
            service.deprecate("RSTXXX", {"ref": "GRNDCH"})
        assert exc.value.code == "resource.hierarchy"
        assert service.get("RSTXXX").status == "active" and service.get("KRRSNX").data["broader"] == {"ref": "RSTXXX"}

    @pytest.mark.parametrize(
        "ref,item", [("RSTXXX", "import.replaces_itself"), ("NOPEXX", "resource.replacement_unknown")]
    )
    def test_itself_or_a_missing_replacement_is_refused(self, vocab, ref, item):
        _, _, service = vocab
        with pytest.raises(Invalid) as exc:
            service.deprecate("RSTXXX", {"ref": ref})
        assert exc.value.code == "resource.replacement" and [i.code for i in exc.value.items] == [item]

    def test_a_deprecated_replacement_is_refused(self, vocab):
        _, _, service = vocab
        service.deprecate("KRRSNX")
        with pytest.raises(Invalid) as exc:
            service.deprecate("RSTXXX", {"ref": "KRRSNX"})
        assert [i.code for i in exc.value.items] == ["resource.replacement_unknown"]

    def test_deprecated_referrers_are_not_rewritten(self, vocab):
        _, _, service = vocab
        service.create("skos:Concept", "RSTNEW", {"prefLabel": {"de": "Neu"}})
        service.deprecate("KRRSNX")
        service.deprecate("RSTXXX", {"ref": "RSTNEW"})
        assert service.get("KRRSNX").data["broader"] == {"ref": "RSTXXX"}

    def test_a_referrer_saved_with_the_version_before_the_move_is_stale(self, vocab):
        """Lock order project → old → referrers: the rewrite is a new version of the referrer; a client still holding the old one
        gets 409 instead of writing the old parent back."""
        _, _, service = vocab
        service.create("skos:Concept", "RSTNEW", {"prefLabel": {"de": "Neu"}})
        read_at = service.get("KRRSNX").updated_at
        service.deprecate("RSTXXX", {"ref": "RSTNEW"})
        with pytest.raises(Conflict) as exc:
            service.update("KRRSNX", {"prefLabel": {"de": "K"}, "broader": {"ref": "RSTXXX"}}, base=read_at)
        assert exc.value.code == "resource.stale"
        assert service.get("KRRSNX").data["broader"] == {"ref": "RSTNEW"}


class TestClasses:
    def test_subclasses_domains_and_ranges_follow_the_replacement(self, world):
        users, _ = world
        project = ProjectService(users["owner"]).create({"slug": "model", "kind": "ontology", "title": {"en": "m"}})
        service = ResourceService(project, users["owner"])
        old = service.create("owl:Class", None, {"label": {"en": "Thing"}})
        new = service.create("owl:Class", None, {"label": {"en": "Object"}})
        sub = service.create("owl:Class", None, {"label": {"en": "Vase"}, "subClassOf": [{"ref": old.local_id}]})
        prop = service.create(
            "owl:ObjectProperty", None, {"label": {"en": "made of"}, "domain": [{"ref": old.local_id}]}
        )
        service.deprecate(old.local_id, {"ref": new.local_id})
        assert service.get(sub.local_id).data["subClassOf"] == [{"ref": new.local_id}]
        assert service.get(prop.local_id).data["domain"] == [{"ref": new.local_id}]
        assert targets(service.get(sub.local_id)) == {new.local_id}


class TestRecords:
    def test_interventions_follow_the_replacement_and_other_projects_keep_their_link(self, things):
        users, doc = things
        service = records(things)
        old, new = service.create({"identifier": "O"}, OBJ), service.create({"identifier": "O2"}, OBJ)
        intervention = service.create({"name": "Cleaning", BACK_KEY: {"ref": old.local_id}}, INT)
        museum = ProjectService(users["owner"]).create(
            {"slug": "museum", "kind": "documentation", "title": {"en": "m"}}
        )
        ProfileService(users["owner"]).pin(museum, "forms", "1")
        museum.refresh_from_db()
        uri = UriBuilder().project_namespace(doc) + old.local_id
        foreign = RecordService(museum, users["owner"]).create({"name": "Loan", BACK_KEY: {"uri": uri}}, INT)
        assert warned(new)
        old.refresh_from_db()
        service.deprecate(old.local_id, {"ref": new.local_id}, old.updated_at)
        intervention.refresh_from_db()
        assert intervention.data[BACK_KEY] == {"ref": new.local_id} and targets(intervention) == {new.local_id}
        names = service.names()
        new.refresh_from_db()
        assert [c["id"] for c in service.describe(new, names, linked=True)["linked"][LIST_KEY]] == [
            intervention.local_id
        ]
        assert not warned(new)
        foreign.refresh_from_db()
        assert foreign.data[BACK_KEY] == {"uri": uri} and targets(foreign) == {old.local_id}
        page = client_for("viewer", users).get(f"{URL}/{old.local_id}").json()
        assert page["status"] == "deprecated" and page["replaced_by"] == {"ref": new.local_id}

    def test_a_deprecated_record_is_read_only(self, things):
        service = records(things)
        record = service.create({"identifier": "O"}, OBJ)
        deprecated = service.deprecate(record.local_id, None, record.updated_at)
        with pytest.raises(Conflict) as exc:
            service.deprecate(record.local_id, None, deprecated.updated_at)
        assert exc.value.code == "record.deprecated"

    def test_a_deprecated_child_leaves_its_parents_list(self, things):
        service = records(things)
        obj = service.create({"identifier": "O"}, OBJ)
        intervention = service.create({"name": "Cleaning", BACK_KEY: {"ref": obj.local_id}}, INT)
        assert not warned(obj)
        service.deprecate(intervention.local_id, None, intervention.updated_at)
        assert warned(obj)

    def test_a_stale_deprecate_is_refused(self, things):
        service = records(things)
        record = service.create({"identifier": "O"}, OBJ)
        read_at = record.updated_at
        service.update(record.local_id, {"identifier": "O1"}, read_at)
        with pytest.raises(Conflict) as exc:
            service.deprecate(record.local_id, None, read_at)
        assert exc.value.code == "record.stale"

    @pytest.mark.parametrize("actor,expected", WRITERS)
    def test_permissions(self, things, actor, expected):
        users, _ = things
        old, new = records(things).create({"identifier": "O"}, OBJ), records(things).create({"identifier": "O2"}, OBJ)
        body = {"replaced_by": {"ref": new.local_id}, "updated_at": old.updated_at.isoformat()}
        response = call(client_for(actor, users), "post", f"{URL}/{old.local_id}/deprecate", body)
        assert response.status_code == (expected or 200)
        old.refresh_from_db()
        assert old.status == ("deprecated" if expected is None else "active")
        if expected is None:
            assert response.json()["replaced_by"] == {"ref": new.local_id}

    def test_the_resources_route_stays_closed_for_records(self, things):
        users, _ = things
        record = records(things).create({"identifier": "O"}, OBJ)
        url = f"/api/projects/things/resources/item/deprecate?local_id={record.local_id}"
        response = call(client_for("editor", users), "post", url, {"updated_at": record.updated_at.isoformat()})
        assert response.status_code == 404 and response.json()["code"] == "resource.records_only"


class TestSlugs:
    @pytest.mark.parametrize("released", [False, True])
    def test_a_slug_cannot_change(self, world, released):
        users, projects = world
        if released:
            Project.objects.filter(pk=projects["private"].pk).update(status="released")
        response = call(client_for("owner", users), "patch", "/api/projects/private-vocab", {"slug": "renamed-vocab"})
        assert (
            response.status_code == 422
        )  # `Invalid`, the status of every refused input here (the package said 400, Q140)
        assert (response.json()["code"], response.json()["field"]) == ("project.slug_fixed", "slug")
        assert Project.objects.filter(slug="private-vocab").exists()

    def test_the_update_schema_has_no_slug(self):
        assert "slug" not in api.get_openapi_schema()["components"]["schemas"]["ProjectUpdate"]["properties"]

    def test_a_project_with_a_wrong_slug_and_no_release_can_be_deleted(self, world):
        users, _ = world
        ProjectService(users["owner"]).create({"slug": "wrong-slug", "kind": "vocabulary", "title": {"en": "x"}})
        assert call(client_for("owner", users), "delete", "/api/projects/wrong-slug").status_code == 204
        assert not Project.objects.filter(slug="wrong-slug").exists()

    def test_a_released_project_cannot_be_deleted(self, world):
        users, _ = world
        project = ProjectService(users["owner"]).create(
            {"slug": "kept-slug", "kind": "vocabulary", "title": {"en": "x"}}
        )
        ResourceService(project, users["owner"]).create("skos:Concept", None, {"prefLabel": {"de": "A"}})
        ReleaseService(users["owner"]).create(project, "1")
        assert call(client_for("owner", users), "delete", "/api/projects/kept-slug").status_code == 409
