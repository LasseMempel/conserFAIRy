"""WP-102 (ADR-0026 C4–C6, C8, C9): projects in an organisation's namespace, created by its members; organisation admins as
fallback owners; the organisation group of the record search lives in `tests_record_search.py`."""

import pytest
from django.conf import settings
from django.core.files.uploadedfile import SimpleUploadedFile
from django.utils import timezone
from rdflib import URIRef

from core.models import Membership, Organisation, OrganisationMembership, Project
from core.permissions import ProjectPermissions
from core.services.errors import Conflict, Forbidden, Invalid
from core.services.identifiers import UriBuilder
from core.services.importers.ontology import OntologyImportService
from core.services.importers.vocabulary import VocabularyImportService
from core.services.links import LinkBuilder
from core.services.organisations import OrganisationMembershipService
from core.services.profiles import ProfileService
from core.services.projects import MembershipService, ProjectService
from core.services.record_export import RecordExportService
from core.services.records import RecordService
from core.services.releases import ReleaseService
from core.services.resources import ResourceService
from core.services.uri_overlaps import UriOverlapService
from core.testing import ORCID, call, client_for
from core.testing.locks import second_waits
from core.testing.records import DOC, NAME
from core.testing.vocabularies import vocabulary

ONTOLOGY_HEADER = """@prefix owl: <http://www.w3.org/2002/07/owl#> . @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix dcterms: <http://purl.org/dc/terms/> .
<https://example.org/mine> a owl:Ontology ; dcterms:title "Mine"@en ; owl:versionInfo "1" ;
    dcterms:license <https://creativecommons.org/licenses/by/4.0/> .
"""


@pytest.fixture(autouse=True)
def _offline(no_network):
    """Parsers never fetch (ADR-0018)."""


def base() -> str:
    return settings.BASE_URI


@pytest.fixture
def org(world):
    """`leiza`: `owner` admin, `editor` and `contributor` members; `other` is a stranger."""
    users, _ = world
    organisation = Organisation.objects.create(segment="leiza", name={"en": "LEIZA"}, verified_at=timezone.now())
    for name, role in (("owner", "admin"), ("editor", "member"), ("contributor", "member")):
        OrganisationMembership.objects.create(organisation=organisation, user=users[name], role=role)
    return users


def create(user, slug: str = "conservationthesaurus", kind: str = "vocabulary", **extra) -> Project:
    data = {"slug": slug, "kind": kind, "title": {"en": slug}, "organisation": "leiza", **extra}
    return ProjectService(user).create(data)


def owners(project: Project) -> set[str]:
    return set(project.memberships.filter(role="owner").values_list("user__username", flat=True))


class TestUris:
    def test_concepts_and_records_live_under_the_segment_and_parse_back(self, org, setup):
        users = org
        thesaurus = create(users["editor"])
        concept = ResourceService(thesaurus, users["editor"]).create(
            "skos:Concept", None, {"prefLabel": {"en": "Rost"}}
        )
        uri = UriBuilder().resource_uri(concept)
        assert uri == f"{base()}leiza/conservationthesaurus/{concept.local_id}"
        assert UriBuilder().parse(uri) == ("leiza", "conservationthesaurus", concept.local_id)
        doc = create(users["owner"], "objects", "documentation")
        ProfileService(users["owner"]).pin(doc, "prof", "0.1")
        doc.refresh_from_db()
        record = RecordService(doc, users["owner"]).create({NAME: "Vase"}, DOC)
        record_uri = UriBuilder().resource_uri(record)
        assert record_uri == f"{base()}leiza/objects/{record.local_id}"
        assert UriBuilder().parse(record_uri).segment == "leiza"
        ReleaseService(users["owner"]).create(doc, "1")
        assert (URIRef(record_uri), None, None) in RecordExportService(doc).release("1").graph

    @pytest.mark.parametrize(
        "suffix, parsed",
        [
            ("kur/ABC234", (None, "kur", "ABC234")),
            ("leiza/kur/ABC234", ("leiza", "kur", "ABC234")),
            ("kur/version/1", None),  # a version IRI
            ("leiza/kur/version/1", None),
            ("leiza/kur", None),  # a project URI
            ("leiza/kur/", None),
            ("leiza/ABC234", None),
            ("kur/x/ABC234", None),  # `kur` is no organisation segment
            ("leiza/kur/ABC234/x", None),
            ("leiza/kur/ABC234?x=1", None),
        ],
    )
    def test_parse_with_and_without_segment(self, org, suffix, parsed):
        assert UriBuilder().parse(base() + suffix) == parsed

    def test_parse_looks_up_a_segment_once_per_builder(self, org, django_assert_num_queries):
        uris = UriBuilder()
        with django_assert_num_queries(1):
            uris.parse(base() + "leiza/a/ABC234")
            uris.parse(base() + "leiza/b/ABC234")

    def test_version_iri_and_release_namespace_follow_the_segment(self, org):
        users = org
        project = create(users["editor"], "onto2", "ontology")
        ResourceService(project, users["editor"]).create("owl:Class", None, {"label": {"en": "A"}})
        release = ReleaseService(users["editor"]).create(project, "1")
        assert UriBuilder().version_uri(release) == f"{base()}leiza/onto2/version/1"
        assert ReleaseService.namespace(release) == f"{base()}leiza/onto2/"
        assert UriBuilder().project_uri(project) == f"{base()}leiza/onto2"

    def test_overlap_warnings_read_the_segment(self, org):
        """Review of WP-102: a file in the organisation project's derived namespace overlaps it; `BASE_URI/<slug>/` does not."""
        users = org
        create(users["editor"])
        service = UriOverlapService(users["editor"])
        found = service.overlaps(namespace=f"{base()}leiza/conservationthesaurus/")
        assert [(e["project"], e["namespace"]) for e in found] == [("conservationthesaurus", True)]
        assert service.overlaps(namespace=f"{base()}conservationthesaurus/") == []


class TestCreate:
    @pytest.mark.parametrize(
        "actor, status, code",
        [
            ("owner", 201, None),  # organisation admin
            ("editor", 201, None),  # member
            ("other", 403, "organisation.not_member"),
            ("superuser", 403, "organisation.not_member"),  # site admins are no members
            ("anonymous", 401, None),
        ],
    )
    def test_only_members_create_projects_in_it(self, org, actor, status, code):
        body = {"slug": "conservationthesaurus", "kind": "vocabulary", "title": {"en": "T"}, "organisation": "leiza"}
        response = call(client_for(actor, org), "post", "/api/projects", body)
        assert response.status_code == status
        if code:
            assert response.json()["code"] == code
        if status == 201:
            assert response.json()["organisation"] == {"segment": "leiza", "name": {"en": "LEIZA"}}
            assert response.json()["effective_namespace"] == f"{base()}leiza/conservationthesaurus/"
        assert Project.objects.filter(slug="conservationthesaurus").exists() == (status == 201)

    def test_unknown_organisation_and_personal_projects(self, org):
        client = client_for("editor", org)
        body = {"slug": "mine", "kind": "vocabulary", "title": {"en": "T"}}
        response = call(client, "post", "/api/projects", {**body, "organisation": "nowhere"})
        assert (response.status_code, response.json()["code"]) == (404, "organisation.not_found")
        assert call(client, "post", "/api/projects", body).json()["organisation"] is None

    @pytest.mark.parametrize("actor, status", [("editor", 201), ("owner", 201), ("other", 403), ("anonymous", 401)])
    def test_import_into_an_organisation(self, org, actor, status):
        content = vocabulary("1", {"a": "A"})
        response = client_for(actor, org).post(
            "/api/projects/import/vocabulary",
            {"file": SimpleUploadedFile("v.ttl", content), "slug": "voc", "mode": "frozen", "organisation": "leiza"},
        )
        assert response.status_code == status
        assert Project.objects.filter(slug="voc", organisation__segment="leiza").exists() == (status == 201)

    def test_the_segment_is_no_import_slug(self, org):
        with pytest.raises(Invalid) as error:
            VocabularyImportService(org["other"]).run(vocabulary("1", {"a": "A"}), "v.ttl", "leiza", "frozen")
        assert error.value.code == "project.slug_reserved"

    def test_reused_ontology_in_an_organisation_references_an_organisation_release(self, org):
        users = org
        source = create(users["editor"], "kur", "ontology", visibility="public")
        cls = ResourceService(source, users["editor"]).create("owl:Class", None, {"label": {"en": "A"}})
        ReleaseService(users["editor"]).create(source, "1")
        content = (ONTOLOGY_HEADER + f'<{UriBuilder().resource_uri(cls)}> a owl:Class ; rdfs:label "A"@en .').encode()
        project, _ = OntologyImportService(users["contributor"]).run(
            content, "o.ttl", "mine", "reused", organisation="leiza"
        )
        assert list(project.imports.all()) == [source.releases.get()]
        assert UriBuilder().project_uri(project) == f"{base()}leiza/mine"

    def test_organisation_detail_lists_public_projects_only(self, org):
        create(org["editor"], "open", visibility="public")
        create(org["editor"], "closed")
        for actor in ("anonymous", "editor"):  # membership does not show private projects (C9)
            projects = client_for(actor, org).get("/api/organisations/leiza").json()["projects"]
            assert [p["slug"] for p in projects] == ["open"]


class TestLinks:
    def test_slug_and_segment_together_name_the_defining_project(self, org):
        users = org
        in_org = create(users["editor"], "inorg", visibility="public")
        personal = ProjectService(users["editor"]).create(
            {"slug": "personal", "kind": "vocabulary", "title": {"en": "p"}, "visibility": "public"}
        )
        ids = {}
        for project in (in_org, personal):
            ids[project.slug] = (
                ResourceService(project, users["editor"])
                .create("skos:Concept", None, {"prefLabel": {"en": "x"}})
                .local_id
            )
            ReleaseService(users["editor"]).create(project, "1")
        writer = ProjectService(users["other"]).create({"slug": "writer", "kind": "vocabulary", "title": {"en": "w"}})
        links = LinkBuilder(writer, lambda lid: None, users["other"])
        assert links.resolve_uri(f"{base()}leiza/inorg/{ids['inorg']}").project == in_org
        assert links.resolve_uri(f"{base()}inorg/{ids['inorg']}") is None  # no personal project `inorg`
        assert links.resolve_uri(f"{base()}leiza/personal/{ids['personal']}") is None  # `personal` is not in leiza
        own = LinkBuilder(in_org, lambda lid: f"local:{lid}", users["editor"])
        assert own.resolve_uri(f"{base()}leiza/inorg/{ids['inorg']}") == f"local:{ids['inorg']}"


class TestFallbackOwners:
    def test_an_organisation_admin_has_no_rights_in_its_projects(self, org):
        project = create(org["editor"])
        assert ProjectPermissions(org["owner"], project).role is None
        assert ProjectPermissions(org["contributor"], project).role is None

    def test_the_last_member_owner_leaves_and_the_admins_become_owners(self, org):
        users = org
        project = create(users["editor"])
        Membership.objects.create(
            project=project, user=users["other"], role="owner"
        )  # an owner outside the organisation
        response = call(
            client_for("editor", users), "delete", f"/api/projects/{project.slug}/members/{ORCID['editor']}"
        )
        assert response.status_code == 204
        assert owners(project) == {"owner", "other"}  # the plain member `contributor` gets nothing

    def test_no_fallback_while_another_member_owns_it(self, org):
        users = org
        project = create(users["editor"])
        Membership.objects.create(project=project, user=users["contributor"], role="owner")
        MembershipService(users["editor"]).remove(project.slug, ORCID["editor"])
        assert owners(project) == {"contributor"}

    def test_an_admin_who_leaves_is_not_made_owner_again(self, org):
        users = org
        project = create(users["owner"])
        with pytest.raises(Conflict) as error:  # the only admin: nobody would own it
            MembershipService(users["owner"]).remove(project.slug, ORCID["owner"])
        assert error.value.code == "member.last_owner" and owners(project) == {"owner"}
        OrganisationMembership.objects.create(organisation=project.organisation, user=users["viewer"], role="admin")
        MembershipService(users["owner"]).remove(project.slug, ORCID["owner"])
        assert owners(project) == {"viewer"}

    def test_a_viewer_leaving_grants_nothing(self, org):
        users = org
        project = create(users["editor"])
        Membership.objects.filter(project=project).update(
            user=users["other"]
        )  # no member owner (not reachable via API)
        Membership.objects.create(project=project, user=users["contributor"], role="viewer")
        MembershipService(users["other"]).remove(project.slug, ORCID["contributor"])
        assert owners(project) == {"other"}

    def test_removal_from_the_organisation(self, org):
        users = org
        alone = create(users["editor"], "alone")
        shared = create(users["editor"], "shared")
        Membership.objects.create(project=shared, user=users["contributor"], role="owner")
        OrganisationMembershipService(users["owner"]).remove("leiza", ORCID["editor"])
        assert owners(alone) == {"editor", "owner"}  # project roles stay (C10)
        assert owners(shared) == {"editor", "contributor"}

    def test_the_last_member_owner_is_not_demoted(self, org):
        users = org
        project = create(users["editor"])
        Membership.objects.create(project=project, user=users["other"], role="owner")
        with pytest.raises(Conflict) as error:
            MembershipService(users["editor"]).change_role(project.slug, ORCID["editor"], "editor")
        assert error.value.code == "member.last_owner"
        MembershipService(users["editor"]).change_role(project.slug, ORCID["other"], "editor")  # a non-member may go

    def test_personal_projects_keep_the_last_owner_rule(self, org):
        users = org
        project = ProjectService(users["editor"]).create({"slug": "own", "kind": "vocabulary", "title": {"en": "o"}})
        with pytest.raises(Conflict):
            MembershipService(users["editor"]).remove("own", ORCID["editor"])
        assert owners(project) == {"editor"}

    def test_a_stranger_cannot_trigger_a_removal(self, org):
        create(org["editor"])
        with pytest.raises(Forbidden):
            OrganisationMembershipService(org["other"]).remove("leiza", ORCID["editor"])


@pytest.mark.django_db(transaction=True)
class TestLockOrder:
    """Project row first, then the organisation row, on both events (no deadlock between them)."""

    def test_removal_from_the_organisation_waits_for_the_project_lock(self, org):
        users = org
        project = create(users["editor"])
        blocked, result = second_waits(
            lambda: Project.objects.select_for_update().get(pk=project.pk),
            lambda: OrganisationMembershipService(users["owner"]).remove("leiza", ORCID["editor"]),
        )
        assert blocked and result is None
        assert owners(project) == {"editor", "owner"}

    def test_leaving_a_project_waits_for_the_organisation_lock(self, org):
        users = org
        project = create(users["editor"])
        blocked, result = second_waits(
            lambda: Organisation.objects.select_for_update().get(segment="leiza"),
            lambda: MembershipService(users["editor"]).remove(project.slug, ORCID["editor"]),
        )
        assert blocked and result is None
        assert owners(project) == {"owner"}
