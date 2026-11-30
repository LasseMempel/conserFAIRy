"""The public resolver (WP-038): every URI shape (`UriBuilder.split`), `Accept` negotiation, format suffixes, visibility (private
= unknown, unreleased and deleted = unknown, deprecated resolves), and the view (303 + `Vary`, the same 404, throttle)."""

import re
from pathlib import Path

import pytest
from django.contrib.auth.models import AnonymousUser
from django.utils import timezone

from core.api.throttles import ANONYMOUS_EXPORTS
from core.models import Organisation, OrganisationMembership, Project
from core.services.identifiers import PlatformPath, UriBuilder
from core.services.projects import ProjectService
from core.services.records import RecordService
from core.services.releases import ReleaseService
from core.services.resolver import Accept, Resolver
from core.services.resources import ResourceService
from core.testing import client_for
from core.testing.records import DOC, NAME
from core.testing.vocabularies import NS

REPO = Path(__file__).resolve().parents[2]
APP = "https://app.example/cfy"
API = APP + "/api/projects"
TTL, JSONLD, XML, HTML = "text/turtle", "application/ld+json", "application/rdf+xml", "text/html"


@pytest.fixture(autouse=True)
def _offline(no_network):
    """Resolving never fetches (ADR-0018)."""


@pytest.fixture
def uris(settings):
    settings.BASE_URI = NS
    settings.FRONTEND_BASE_URL = APP


@pytest.fixture
def vocabs(world, uris):
    """Both vocabularies: AAAAAA released (version 1), DEPDEP released then deprecated, BBBBBB added after the release."""
    users, projects = world
    for project in projects.values():
        service = ResourceService(project, users["editor"])
        service.create("skos:Concept", "AAAAAA", {"prefLabel": {"en": "Released"}})
        service.create("skos:Concept", "DEPDEP", {"prefLabel": {"en": "Old"}})
        ReleaseService(users["owner"]).create(project, "1")
        service.create("skos:Concept", "BBBBBB", {"prefLabel": {"en": "Later"}})
        service.deprecate("DEPDEP", {"ref": "AAAAAA"})
    return users, projects


def target(user, path: str, accept: str | None = None) -> str | None:
    return Resolver(user or AnonymousUser()).target(NS + path, accept)


# --- URI shapes ---------------------------------------------------------------------------------------------------
@pytest.mark.parametrize(
    "path,expected",
    [
        ("kur", PlatformPath(None, "kur", ())),
        ("kur/", PlatformPath(None, "kur", ())),
        ("kur/ABC234", PlatformPath(None, "kur", ("ABC234",))),
        ("kur/version/1.0", PlatformPath(None, "kur", ("version", "1.0"))),
        ("leiza/kur", PlatformPath("leiza", "kur", ())),
        ("leiza/kur/ABC234", PlatformPath("leiza", "kur", ("ABC234",))),
        ("leiza/kur/version/2", PlatformPath("leiza", "kur", ("version", "2"))),
        ("", None),
        ("leiza", None),  # the organisation itself
        ("leiza/", None),
        ("kur//ABC234", PlatformPath(None, "kur", ("ABC234",))),  # normalised like dot segments (look-alikes count)
        ("kur/ABC234?x=1", None),
        ("kur/ABC234#x", None),
    ],
)
def test_split_reads_every_shape(db, uris, path, expected):
    Organisation.objects.create(segment="leiza", name={"en": "LEIZA"}, verified_at=timezone.now())
    assert UriBuilder().split(NS + path) == expected


def test_split_refuses_other_hosts_and_reads_look_alikes(db, uris):
    assert UriBuilder().split("https://evil.example/conserfairy/kur/ABC234") is None
    assert UriBuilder().split("https://evil.example/?u=" + NS + "kur/ABC234") is None
    assert UriBuilder().split("http://WWW.w3id.org./conserfairy/kur/ABC234") == PlatformPath(None, "kur", ("ABC234",))


# --- Accept -------------------------------------------------------------------------------------------------------
OFFERED = [HTML, TTL, JSONLD]


@pytest.mark.parametrize(
    "header,expected",
    [
        (None, HTML),
        ("", HTML),
        ("*/*", HTML),
        (TTL, TTL),
        ("text/*", HTML),
        ("application/*", JSONLD),
        ("text/html;q=0.5, text/turtle", TTL),
        ("text/turtle;q=0.2, application/ld+json;q=0.9, */*;q=0.1", JSONLD),
        ("text/turtle; q=0, */*", HTML),  # q=0: not acceptable
        ("text/*;q=0.1, text/turtle;q=0.8", TTL),  # the most specific range decides
        ("TEXT/Turtle", TTL),
        (XML, HTML),  # nothing offered: the default
        ("text/turtle;q=abc, application/ld+json;q=0.5", JSONLD),
        ("text/turtle;q=nan, text/turtle;q=7", HTML),
        ("garbage, ;;;, /, a/b/c", HTML),
        (",".join(["x/y"] * 60) + ", text/turtle", HTML),  # ranges past the 50th are ignored
    ],
)
def test_accept_negotiation(header, expected):
    assert Accept.choose(header, OFFERED) == expected


# --- resources ----------------------------------------------------------------------------------------------------
def test_a_term_redirects_to_its_page_or_its_released_rdf(vocabs):
    page = f"{APP}/p/public-vocab/concepts?item=AAAAAA"
    assert target(None, "public-vocab/AAAAAA", HTML) == page
    assert target(None, "public-vocab/AAAAAA") == page
    rdf = f"{API}/public-vocab/releases/1/resources/item/rdf?id=AAAAAA&format="
    assert target(None, "public-vocab/AAAAAA", TTL) == rdf + "ttl"
    assert target(None, "public-vocab/AAAAAA", JSONLD) == rdf + "jsonld"


def test_a_suffix_picks_the_format_whatever_accept_says(vocabs):
    rdf = f"{API}/public-vocab/releases/1/resources/item/rdf?id=AAAAAA&format="
    assert target(None, "public-vocab/AAAAAA.ttl", HTML) == rdf + "ttl"
    assert target(None, "public-vocab/AAAAAA.jsonld", TTL) == rdf + "jsonld"
    assert target(None, "public-vocab/AAAAAA.rdf", XML) is None  # entries have no RDF/XML
    assert target(None, "public-vocab/AAAAAA.csv") is None
    assert target(None, "public-vocab/.ttl") is None


def test_an_entry_whose_id_ends_like_a_suffix_wins(world, uris):
    users, projects = world
    project = projects["public"]
    service = ResourceService(project, users["editor"])
    service.create("skos:Concept", "AAAAAA", {"prefLabel": {"en": "a"}})
    project.resources.create(type="skos:Concept", local_id="AAAAAA.ttl", data={"prefLabel": {"en": "b"}})
    ReleaseService(users["owner"]).create(project, "1")
    assert target(None, "public-vocab/AAAAAA.ttl") == f"{APP}/p/public-vocab/concepts?item=AAAAAA.ttl"
    assert target(None, "public-vocab/AAAAAA.ttl.ttl", HTML).endswith("?id=AAAAAA.ttl&format=ttl")


def test_unreleased_unknown_and_deprecated_entries(vocabs):
    users, _ = vocabs
    for actor in (None, users["owner"]):  # D3: not even members resolve an unpublished entry
        assert target(actor, "public-vocab/BBBBBB") is None
        assert target(actor, "public-vocab/ZZZZZZ") is None
    assert target(None, "public-vocab/DEPDEP", TTL).endswith("?id=DEPDEP&format=ttl")  # the RDF says owl:deprecated
    assert target(None, "public-vocab/DEPDEP") == f"{APP}/p/public-vocab/concepts?item=DEPDEP"


def test_private_projects_resolve_for_members_only(vocabs):
    users, _ = vocabs
    for actor in (None, users["other"]):
        assert target(actor, "private-vocab/AAAAAA", TTL) is None
        assert target(actor, "private-vocab/version/1") is None
        assert target(actor, "private-vocab") is None
    assert target(users["viewer"], "private-vocab/AAAAAA") == f"{APP}/p/private-vocab/concepts?item=AAAAAA"


def test_classes_and_properties_have_their_pages(world, uris):
    users, _ = world
    project = ProjectService(users["owner"]).create(
        {"slug": "onto2", "kind": "ontology", "title": {"en": "O"}, "visibility": "public"}
    )
    service = ResourceService(project, users["owner"])
    service.create("owl:Class", "CLSAAA", {"label": {"en": "Thing"}})
    service.create("owl:ObjectProperty", "PRPAAA", {"label": {"en": "has"}})
    ReleaseService(users["owner"]).create(project, "1.0")
    assert target(None, "onto2/CLSAAA") == f"{APP}/p/onto2/classes?item=CLSAAA"
    assert target(None, "onto2/PRPAAA") == f"{APP}/p/onto2/properties?item=PRPAAA"
    assert target(None, "onto2", XML) == f"{API}/onto2/releases/1.0/rdf?format=xml"  # data models also in RDF/XML
    assert target(None, "onto2.rdf") == f"{API}/onto2/releases/1.0/rdf?format=xml"


def test_a_record_redirects_to_its_page_or_its_released_rdf(setup, uris):
    users, doc = setup
    record = RecordService(doc, users["editor"]).create({NAME: "x"}, DOC)
    ReleaseService(users["owner"]).create(doc, "1")
    later = RecordService(doc, users["editor"]).create({NAME: "later"}, DOC)
    viewer, notation = users["viewer"], record.local_id
    assert target(viewer, f"doc/{notation}") == f"{APP}/p/doc/records/{notation}"
    assert target(viewer, f"doc/{notation}", TTL) == f"{API}/doc/releases/1/records/{notation}/rdf?format=ttl"
    assert target(viewer, f"doc/{later.local_id}") is None
    assert target(None, f"doc/{notation}") is None


# --- projects and versions ----------------------------------------------------------------------------------------
def test_a_project_redirects_to_its_page_or_its_latest_release(vocabs):
    users, projects = vocabs
    ReleaseService(users["owner"]).create(projects["public"], "2")
    for path in ("public-vocab", "public-vocab/"):
        assert target(None, path) == f"{APP}/p/public-vocab"
        assert target(None, path, TTL) == f"{API}/public-vocab/releases/2/rdf?format=ttl"
    assert target(None, "public-vocab.jsonld") == f"{API}/public-vocab/releases/2/rdf?format=jsonld"
    assert target(None, "public-vocab", XML) == f"{APP}/p/public-vocab"  # vocabularies have no RDF/XML: the default


def test_a_version_iri_resolves_to_its_release(vocabs):
    users, projects = vocabs
    ReleaseService(users["owner"]).create(projects["public"], "2")
    assert target(None, "public-vocab/version/1") == f"{APP}/p/public-vocab/releases"
    assert target(None, "public-vocab/version/1", TTL) == f"{API}/public-vocab/releases/1/rdf?format=ttl"
    assert target(None, "public-vocab/version/1.ttl") == f"{API}/public-vocab/releases/1/rdf?format=ttl"
    assert target(None, "public-vocab/version/3") is None
    assert target(None, "public-vocab/version/1/x") is None


def test_unreleased_projects_and_other_namespaces_are_unknown(world, uris):
    users, projects = world
    assert target(users["owner"], "public-vocab") is None  # no release yet
    project = projects["public"]
    project.namespace = "https://example.org/own/"
    project.save()
    ReleaseService(users["owner"]).create(project, "1")
    assert target(None, "public-vocab") is None  # D5: resolved by whoever owns that domain
    assert target(None, "nope/AAAAAA") is None


def test_organisation_projects_resolve_only_under_their_segment(world, uris):
    users, _ = world
    organisation = Organisation.objects.create(segment="leiza", name={"en": "LEIZA"}, verified_at=timezone.now())
    OrganisationMembership.objects.create(organisation=organisation, user=users["owner"], role="admin")
    project = ProjectService(users["owner"]).create(
        {"slug": "thes", "kind": "vocabulary", "title": {"en": "T"}, "organisation": "leiza", "visibility": "public"}
    )
    ResourceService(project, users["owner"]).create("skos:Concept", "AAAAAA", {"prefLabel": {"en": "a"}})
    ReleaseService(users["owner"]).create(project, "1")
    assert target(None, "leiza/thes/AAAAAA") == f"{APP}/p/thes/concepts?item=AAAAAA"
    assert target(None, "leiza/thes/version/1", TTL) == f"{API}/thes/releases/1/rdf?format=ttl"
    assert target(None, "thes/AAAAAA") is None  # not its URI
    assert Project.objects.get(slug="public-vocab").organisation is None
    assert target(None, "leiza/public-vocab") is None


# --- view ---------------------------------------------------------------------------------------------------------
def test_the_view_answers_303_with_vary(vocabs):
    users, _ = vocabs
    client = client_for("anonymous", users)
    response = client.get("/id/public-vocab/AAAAAA", HTTP_ACCEPT=TTL)
    assert response.status_code == 303 and "Accept" in response["Vary"]
    assert response["Location"] == f"{API}/public-vocab/releases/1/resources/item/rdf?id=AAAAAA&format=ttl"
    assert client.head("/id/public-vocab/AAAAAA").status_code == 303
    assert client.post("/id/public-vocab/AAAAAA").status_code == 405


def test_private_and_unknown_look_the_same(vocabs):
    users, _ = vocabs
    client = client_for("anonymous", users)
    private, unknown = client.get("/id/private-vocab/AAAAAA"), client.get("/id/nope/AAAAAA")
    assert private.status_code == unknown.status_code == 404
    assert private.content == unknown.content and private["Content-Type"] == unknown["Content-Type"]
    assert client.get("/id/public-vocab/AAAAAA?x=1").status_code == 404  # URIs carry no query
    assert client.get("/id/public-vocab/%2e%2e/private-vocab/AAAAAA").status_code == 404
    assert client_for("viewer", users).get("/id/private-vocab/AAAAAA").status_code == 303


def test_the_view_never_redirects_off_the_app(vocabs):
    users, _ = vocabs
    client = client_for("anonymous", users)
    for path in ("/id//evil.example/x", "/id/https:/evil.example", "/id/public-vocab/AAAAAA/..%2f..%2f..%2fevil"):
        response = client.get(path)
        assert response.status_code == 404 or response["Location"].startswith(APP + "/"), path


def test_anonymous_resolving_shares_the_export_throttle(vocabs, monkeypatch):
    users, _ = vocabs
    monkeypatch.setattr(ANONYMOUS_EXPORTS, "num_requests", 2)
    anonymous = client_for("anonymous", users)
    assert anonymous.get("/id/public-vocab/AAAAAA").status_code == 303
    assert anonymous.get("/api/projects/public-vocab/releases/1/rdf").status_code == 200
    response = anonymous.get("/id/public-vocab/AAAAAA")
    assert response.status_code == 429 and int(response["Retry-After"]) > 0
    assert client_for("viewer", users).get("/id/public-vocab/AAAAAA").status_code == 303


@pytest.mark.parametrize(
    "path,accept",
    [
        ("public-vocab/AAAAAA", TTL),
        ("public-vocab/AAAAAA.jsonld", HTML),
        ("public-vocab", JSONLD),
        ("public-vocab/version/1", TTL),
    ],
)
def test_every_rdf_target_answers(vocabs, settings, path, accept):
    """The targets are real routes: the API answers them with the RDF (the app origin is `FRONTEND_BASE_URL`)."""
    users, _ = vocabs
    client = client_for("anonymous", users)
    location = client.get(f"/id/{path}", HTTP_ACCEPT=accept)["Location"]
    response = client.get(location.removeprefix(APP))
    assert response.status_code == 200, location


def test_a_deprecated_entry_resolves_and_says_so_once_released(vocabs):
    users, projects = vocabs
    client = client_for("anonymous", users)
    released = client.get(client.get("/id/public-vocab/DEPDEP.ttl")["Location"].removeprefix(APP))
    assert b"owl:deprecated" not in released.content  # D2: the latest release still has it active
    ReleaseService(users["owner"]).create(projects["public"], "2")
    response = client.get(client.get("/id/public-vocab/DEPDEP.ttl")["Location"].removeprefix(APP))
    assert b"owl:deprecated" in response.content and b"isReplacedBy" in response.content


def test_nginx_sends_the_resolver_to_the_backend():
    """`/id/` must reach Django, not the SPA fallback (with the API's headers: the server-level `add_header`s)."""
    blocks = (REPO / "frontend" / "nginx.conf.template").read_text().split("    location ")
    proxied = [b for b in blocks if "proxy_pass http://backend;" in b]
    assert len(proxied) == 1
    paths = re.match(r"~ \^\$\{URL_PREFIX\}/\(([a-z_|]+)\)/ \{", proxied[0])
    assert paths and "id" in paths.group(1).split("|")
