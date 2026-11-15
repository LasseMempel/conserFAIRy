"""WP-133: inverse properties (stored once, read from both sides) and equivalent classes/properties as links."""
import pytest

from core.models import ResourceLink
from core.schemas.owl import INVERSE_OF
from core.schemas.registry import expand
from core.services.errors import Conflict
from core.services.graph import GraphService
from core.services.importers.ontology import OntologyImportService
from core.services.projects import ProjectService
from core.services.resources import ResourceService
from core.testing import call, client_for

CRM = "http://www.cidoc-crm.org/cidoc-crm/"
CRM_TTL = f"""@prefix owl: <http://www.w3.org/2002/07/owl#> . @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix dcterms: <http://purl.org/dc/terms/> . @prefix crm: <{CRM}> .
<{CRM}> a owl:Ontology ; dcterms:title "CRM"@en ; owl:versionInfo "7.1" ; owl:versionIRI <{CRM}7.1> .
crm:E1 a owl:Class ; rdfs:label "entity"@en .
crm:P1_is_identified_by a owl:ObjectProperty ; rdfs:label "is identified by"@en ; owl:inverseOf crm:P1i_identifies .
crm:P1i_identifies a owl:ObjectProperty ; rdfs:label "identifies"@en ; owl:inverseOf crm:P1_is_identified_by .
"""


@pytest.fixture(autouse=True)
def _offline(no_network):
    """Parsers never fetch (ADR-0018)."""


@pytest.fixture
def sausages(world):
    """An editable ontology: Sausage, Factory and "made by" (Sausage → Factory)."""
    users, _ = world
    project = ProjectService(users["owner"]).create({"slug": "sausages", "kind": "ontology", "title": {"en": "S"}})
    service = ResourceService(project, users["owner"])
    sausage = service.create("owl:Class", None, {"label": {"en": "Sausage"}})
    factory = service.create("owl:Class", None, {"label": {"en": "Factory"}})
    made_by = service.create("owl:ObjectProperty", None, {"label": {"en": "made by"}, "domain": [{"ref": sausage.local_id}],
                                                          "range": [{"ref": factory.local_id}]})
    return users, project, service, sausage, factory, made_by


def made(sausage, factory, made_by) -> dict:
    return {"label": {"en": "made"}, "domain": [{"ref": factory.local_id}], "range": [{"ref": sausage.local_id}],
            "inverseOf": {"ref": made_by.local_id}}


class TestInverseOf:
    def test_both_directions_read_the_one_stored_link(self, sausages):
        _, _, service, sausage, factory, made_by = sausages
        created = service.create("owl:ObjectProperty", None, made(sausage, factory, made_by))
        link = ResourceLink.objects.get(source=created, property=INVERSE_OF)
        assert link.target == made_by
        assert GraphService.inverse_of(created) == {"ref": made_by.local_id}
        made_by.refresh_from_db()
        assert GraphService.inverse_of(made_by) == {"ref": created.local_id}
        assert GraphService.inverse_of(sausage) is None

    def test_a_file_with_both_directions_keeps_both(self, world):
        users, _ = world
        project, _ = OntologyImportService(users["owner"]).run(CRM_TTL.encode(), "crm.ttl", "crm", "frozen")
        p1 = project.resources.get(local_id=CRM + "P1_is_identified_by")
        p1i = project.resources.get(local_id=CRM + "P1i_identifies")
        assert GraphService.inverse_of(p1) == {"ref": CRM + "P1i_identifies"}
        assert GraphService.inverse_of(p1i) == {"ref": CRM + "P1_is_identified_by"}
        assert ResourceLink.objects.filter(property=INVERSE_OF, source__project=project).count() == 2

    def test_the_reverse_side_stays_inside_the_project(self, world, sausages):
        users, _, _, _, _, made_by = sausages
        other = ProjectService(users["owner"]).create({"slug": "other-onto", "kind": "ontology", "title": {"en": "O"}})
        foreign = ResourceService(other, users["owner"]).create("owl:ObjectProperty", None, {"label": {"en": "x"}})
        ResourceLink.objects.create(source=foreign, property=INVERSE_OF, target=made_by, target_uri="")
        assert GraphService.inverse_of(made_by) is None

    def test_a_crm_uri_resolves_to_the_connected_crm_project(self, world):
        users, _ = world
        crm, _ = OntologyImportService(users["owner"]).run(CRM_TTL.encode(), "crm.ttl", "crm", "frozen", visibility="public")
        mine = ProjectService(users["owner"]).create({"slug": "mine", "kind": "ontology", "title": {"en": "m"}})
        mine.imports.add(crm.releases.get())
        prop = ResourceService(mine, users["owner"]).create("owl:ObjectProperty", None, {
            "label": {"en": "named by"}, "inverseOf": {"uri": CRM + "P1i_identifies"},
            "equivalentProperty": [{"uri": CRM + "P1_is_identified_by"}]})
        links = {link.property: link for link in ResourceLink.objects.filter(source=prop)}
        assert links[INVERSE_OF].target == crm.resources.get(local_id=CRM + "P1i_identifies")
        assert links[expand("owl:equivalentProperty")].target.project == crm

    def test_equivalent_class_rows(self, sausages):
        _, _, service, sausage, _, _ = sausages
        same = service.create("owl:Class", None, {"label": {"en": "Wurst"}, "equivalentClass": [{"ref": sausage.local_id}]})
        assert ResourceLink.objects.get(source=same, property=expand("owl:equivalentClass")).target == sausage
        with pytest.raises(Conflict) as exc:
            service.delete(sausage.local_id)
        assert exc.value.code == "resource.referenced"

    def test_deleting_a_named_inverse_is_refused(self, sausages):
        _, _, service, sausage, factory, made_by = sausages
        service.create("owl:ObjectProperty", None, made(sausage, factory, made_by))
        with pytest.raises(Conflict) as exc:
            service.delete(made_by.local_id)
        assert exc.value.code == "resource.referenced"


class TestApi:
    def item(self, project, local_id: str) -> str:
        return f"/api/projects/{project.slug}/resources/item?local_id={local_id}"

    def test_creating_the_reverse_name_from_the_form(self, sausages):
        """D1: one create request for the new property; the original is not written and shows the reverse name."""
        users, project, _, sausage, factory, made_by = sausages
        owner = client_for("owner", users)
        before = made_by.updated_at
        response = call(owner, "post", f"/api/projects/{project.slug}/resources",
                        {"type": "owl:ObjectProperty", "data": made(sausage, factory, made_by)})
        assert response.status_code == 201
        created = response.json()
        assert created["data"]["domain"] == [{"ref": factory.local_id}] and created["data"]["range"] == [{"ref": sausage.local_id}]
        body = owner.get(self.item(project, made_by.local_id)).json()
        assert body["inverse"] == {"ref": created["local_id"]} and "inverseOf" not in body["data"]
        made_by.refresh_from_db()
        assert made_by.updated_at == before
        assert owner.get(self.item(project, created["local_id"])).json()["inverse"] == {"ref": made_by.local_id}
        assert owner.get(self.item(project, sausage.local_id)).json()["inverse"] is None

    def test_permissions(self, sausages):
        users, project, _, sausage, factory, made_by = sausages
        payload = {"type": "owl:ObjectProperty", "data": made(sausage, factory, made_by)}
        assert call(client_for("viewer", users), "post", f"/api/projects/{project.slug}/resources", payload).status_code in (403, 404)
        assert client_for("other", users).get(self.item(project, made_by.local_id)).status_code == 404  # private
        response = call(client_for("owner", users), "delete", self.item(project, made_by.local_id))
        assert response.status_code == 204  # no referrer yet
