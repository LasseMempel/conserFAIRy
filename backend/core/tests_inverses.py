"""WP-133: inverse properties (stored once, read from both sides) and equivalent classes/properties as links."""

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext

from core.models import ResourceLink
from core.schemas.owl import INVERSE_OF
from core.schemas.registry import expand
from core.services.errors import Conflict, Invalid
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
    made_by = service.create(
        "owl:ObjectProperty",
        None,
        {"label": {"en": "made by"}, "domain": [{"ref": sausage.local_id}], "range": [{"ref": factory.local_id}]},
    )
    return users, project, service, sausage, factory, made_by


def made(sausage, factory, made_by) -> dict:
    return {
        "label": {"en": "made"},
        "domain": [{"ref": factory.local_id}],
        "range": [{"ref": sausage.local_id}],
        "inverseOf": {"ref": made_by.local_id},
    }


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
        crm, _ = OntologyImportService(users["owner"]).run(
            CRM_TTL.encode(), "crm.ttl", "crm", "frozen", visibility="public"
        )
        mine = ProjectService(users["owner"]).create({"slug": "mine", "kind": "ontology", "title": {"en": "m"}})
        mine.imports.add(crm.releases.get())
        prop = ResourceService(mine, users["owner"]).create(
            "owl:ObjectProperty",
            None,
            {
                "label": {"en": "named by"},
                "inverseOf": {"uri": CRM + "P1i_identifies"},
                "equivalentProperty": [{"uri": CRM + "P1_is_identified_by"}],
            },
        )
        links = {link.property: link for link in ResourceLink.objects.filter(source=prop)}
        assert links[INVERSE_OF].target == crm.resources.get(local_id=CRM + "P1i_identifies")
        assert links[expand("owl:equivalentProperty")].target.project == crm

    def test_equivalent_class_rows(self, sausages):
        _, _, service, sausage, _, _ = sausages
        same = service.create(
            "owl:Class", None, {"label": {"en": "Wurst"}, "equivalentClass": [{"ref": sausage.local_id}]}
        )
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
        response = call(
            owner,
            "post",
            f"/api/projects/{project.slug}/resources",
            {"type": "owl:ObjectProperty", "data": made(sausage, factory, made_by)},
        )
        assert response.status_code == 201
        created = response.json()
        assert created["data"]["domain"] == [{"ref": factory.local_id}] and created["data"]["range"] == [
            {"ref": sausage.local_id}
        ]
        body = owner.get(self.item(project, made_by.local_id)).json()
        assert body["inverse"] == {"ref": created["local_id"]} and "inverseOf" not in body["data"]
        made_by.refresh_from_db()
        assert made_by.updated_at == before
        assert owner.get(self.item(project, created["local_id"])).json()["inverse"] == {"ref": made_by.local_id}
        assert owner.get(self.item(project, sausage.local_id)).json()["inverse"] is None

    def test_permissions(self, sausages):
        users, project, _, sausage, factory, made_by = sausages
        payload = {"type": "owl:ObjectProperty", "data": made(sausage, factory, made_by)}
        assert call(
            client_for("viewer", users), "post", f"/api/projects/{project.slug}/resources", payload
        ).status_code in (403, 404)
        assert client_for("other", users).get(self.item(project, made_by.local_id)).status_code == 404  # private
        response = call(client_for("owner", users), "delete", self.item(project, made_by.local_id))
        assert response.status_code == 204  # no referrer yet


@pytest.fixture
def pair(sausages):
    """ "made by" (Sausage, Pork → Factory) and its reverse "made" (Factory → Sausage, Pork), stored on "made"."""
    users, project, service, sausage, factory, made_by = sausages
    pork = service.create("owl:Class", None, {"label": {"en": "Pork"}})
    lists = {"domain": [{"ref": sausage.local_id}, {"ref": pork.local_id}], "range": [{"ref": factory.local_id}]}
    made_by = service.update(made_by.local_id, {"label": {"en": "made by"}, **lists})
    reverse = service.create(
        "owl:ObjectProperty",
        None,
        {
            "label": {"en": "made"},
            "domain": lists["range"],
            "range": lists["domain"],
            "inverseOf": {"ref": made_by.local_id},
        },
    )
    return users, project, service, (sausage, pork, factory), made_by, reverse


class TestPairsFollow:
    """WP-150 (Q111, Q112): the two properties of a pair follow each other; a relation that becomes a value leaves the pair."""

    def test_the_reverse_follows_the_lists(self, pair):
        users, project, service, (sausage, pork, factory), made_by, reverse = pair
        before = reverse.updated_at
        service.update(
            made_by.local_id,
            {"label": {"en": "made by"}, "domain": [{"ref": pork.local_id}], "range": [{"ref": factory.local_id}]},
        )
        reverse.refresh_from_db()
        assert reverse.data["range"] == [{"ref": pork.local_id}] and reverse.data["domain"] == [
            {"ref": factory.local_id}
        ]
        assert reverse.data["inverseOf"] == {"ref": made_by.local_id} and reverse.updated_at > before
        assert set(
            ResourceLink.objects.filter(source=reverse, property=expand("rdfs:range")).values_list("target", flat=True)
        ) == {pork.pk}

    def test_the_stored_side_also_pulls_the_other(self, pair):
        _, _, service, (sausage, _, factory), made_by, reverse = pair
        service.update(
            reverse.local_id,
            {
                "label": {"en": "made"},
                "domain": [{"ref": factory.local_id}],
                "range": [{"ref": sausage.local_id}],
                "inverseOf": {"ref": made_by.local_id},
            },
        )
        made_by.refresh_from_db()
        assert made_by.data["domain"] == [{"ref": sausage.local_id}]

    def test_removing_both_ends_leaves_both_unconnected(self, pair):
        _, _, service, _, made_by, reverse = pair
        service.update(made_by.local_id, {"label": {"en": "made by"}})
        reverse.refresh_from_db()
        assert "domain" not in reverse.data and "range" not in reverse.data and "inverseOf" in reverse.data

    def test_a_label_change_does_not_write_the_reverse(self, pair):
        _, _, service, _, made_by, reverse = pair
        before = reverse.updated_at
        service.update(made_by.local_id, {**made_by.data, "label": {"en": "produced by"}})
        reverse.refresh_from_db()
        assert reverse.updated_at == before

    def test_an_open_form_of_the_reverse_is_stale_afterwards(self, pair):
        _, _, service, (_, pork, factory), made_by, reverse = pair
        read_at = reverse.updated_at
        service.update(
            made_by.local_id,
            {"label": {"en": "made by"}, "domain": [{"ref": pork.local_id}], "range": [{"ref": factory.local_id}]},
        )
        with pytest.raises(Conflict) as exc:
            service.update(reverse.local_id, reverse.data, base=read_at)
        assert exc.value.code == "resource.stale"

    def test_a_relation_that_becomes_a_value_leaves_the_pair(self, pair):
        _, _, service, _, made_by, reverse = pair
        value = {"label": {"en": "made by"}, "range": [{"uri": "http://www.w3.org/2001/XMLSchema#string"}]}
        service.update(made_by.local_id, value, type_iri="owl:DatatypeProperty")
        reverse.refresh_from_db()
        assert "inverseOf" not in reverse.data
        assert not ResourceLink.objects.filter(property=INVERSE_OF).exists()

    def test_the_own_reverse_name_goes_with_the_switch(self, pair):
        _, _, service, _, made_by, reverse = pair
        data = {
            "label": {"en": "made"},
            "range": [{"uri": "http://www.w3.org/2001/XMLSchema#string"}],
            "inverseOf": {"ref": made_by.local_id},
        }
        assert "inverseOf" not in service.update(reverse.local_id, data, type_iri="owl:DatatypeProperty").data

    def test_a_partner_in_another_project_is_never_written(self, world, sausages):
        users, _, service, sausage, factory, made_by = sausages
        other = ProjectService(users["owner"]).create({"slug": "others", "kind": "ontology", "title": {"en": "O"}})
        outside = ResourceService(other, users["owner"]).create(
            "owl:ObjectProperty",
            None,
            {"label": {"en": "makes"}, "inverseOf": {"uri": ResourceService.describe(made_by)["uri"]}},
        )
        before = outside.updated_at
        service.update(made_by.local_id, {"label": {"en": "made by"}, "domain": [{"ref": factory.local_id}]})
        outside.refresh_from_db()
        assert outside.updated_at == before and "range" not in outside.data

    def test_the_api_swaps_the_change_into_the_reverse(self, pair):
        users, project, _, (sausage, pork, factory), made_by, reverse = pair
        body = {
            "type": "owl:ObjectProperty",
            "data": {
                "label": {"en": "made by"},
                "domain": [{"ref": pork.local_id}],
                "range": [{"ref": factory.local_id}],
            },
            "updated_at": made_by.updated_at.isoformat(),
        }
        owner = client_for("owner", users)
        assert (
            call(
                owner, "put", f"/api/projects/{project.slug}/resources/item?local_id={made_by.local_id}", body
            ).status_code
            == 200
        )
        shown = owner.get(f"/api/projects/{project.slug}/resources/item?local_id={reverse.local_id}").json()
        assert shown["data"]["range"] == [{"ref": pork.local_id}]

    @pytest.mark.parametrize("write", ["update", "deprecate", "delete"])
    def test_every_write_locks_the_project_row_first(self, pair, write):
        """Review WP-150: update takes project → property → partners; deprecate and delete took the resource before the project
        (`_bump_revision`), so a deprecate of the partner and an update of the pair could deadlock."""
        _, _, service, (_, pork, _), made_by, _ = pair
        ham = service.create("owl:Class", None, {"label": {"en": "Ham"}})
        with CaptureQueriesContext(connection) as queries:
            if write == "update":
                service.update(made_by.local_id, made_by.data)
            elif write == "deprecate":
                service.deprecate(pork.local_id)
            else:
                service.delete(ham.local_id)
        locks = [
            q["sql"]
            for q in queries
            if q["sql"].startswith("SELECT") and "FOR UPDATE" in q["sql"] or q["sql"].startswith(("UPDATE", "DELETE"))
        ]
        assert locks and locks[0].startswith("SELECT") and 'FROM "core_project"' in locks[0]


class TestValues:
    """WP-150 (Q111): a value has no reverse name and no class of this data model as its value."""

    @pytest.mark.parametrize(
        "data, code",
        [
            ({"inverseOf": {"ref": "x"}}, "resource.value_inverse"),
            ({"range": [{"ref": "x"}]}, "resource.value_class_range"),
        ],
    )
    def test_refused(self, sausages, data, code):
        _, _, service, _, _, made_by = sausages
        with pytest.raises(Invalid) as exc:
            service.create("owl:DatatypeProperty", None, {"label": {"en": "name"}, **data})
        assert [item.code for item in exc.value.items] == [code]

    def test_a_class_range_is_refused_on_the_switch(self, sausages):
        """The switch drops `inverseOf`, but a class as value is the caller's mistake: refused, nothing written."""
        _, _, service, _, factory, made_by = sausages
        with pytest.raises(Invalid):
            service.update(
                made_by.local_id,
                {"label": {"en": "made by"}, "range": [{"ref": factory.local_id}]},
                type_iri="owl:DatatypeProperty",
            )
        made_by.refresh_from_db()
        assert made_by.type == expand("owl:ObjectProperty")

    def test_a_datatype_or_outside_address_is_a_value(self, sausages):
        _, _, service, _, _, _ = sausages
        created = service.create(
            "owl:DatatypeProperty",
            None,
            {
                "label": {"en": "name"},
                "range": [
                    {"uri": "http://www.w3.org/2001/XMLSchema#string"},
                    {"uri": "http://www.opengis.net/ont/geosparql#wktLiteral"},
                ],
            },
        )
        assert len(created.data["range"]) == 2

    def test_api_answers_422_with_the_code(self, sausages):
        users, project, _, _, _, made_by = sausages
        body = {
            "type": "owl:DatatypeProperty",
            "data": {"label": {"en": "made by"}, "range": [{"ref": "x"}]},
            "updated_at": made_by.updated_at.isoformat(),
        }
        response = call(
            client_for("owner", users),
            "put",
            f"/api/projects/{project.slug}/resources/item?local_id={made_by.local_id}",
            body,
        )
        assert response.status_code == 422 and response.json()["code"] == "resource.invalid"
        assert [item["code"] for item in response.json()["items"]] == ["resource.value_class_range"]
