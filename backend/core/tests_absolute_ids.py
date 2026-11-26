"""Which local ids are full addresses (WP-221, Q180): any `scheme:` per RFC 3986, the same rule on the server (`is_absolute_uri`,
`KEPT_URI`) and in the browser (`isAbsoluteId`, shared case list); a `tag:` element through import, release and OWL export."""

import json
from pathlib import Path

import pytest
from rdflib import RDF, Graph, URIRef
from rdflib.namespace import OWL

from core.models import Resource
from core.services.exporters.ontology import OntologyExport
from core.services.exporters.resources import ProjectContent
from core.services.identifiers import ALPHABET, KEPT_URI, LEGACY, STRICT, UriBuilder, is_absolute_uri
from core.services.importers.ontology import OntologyImportService
from core.services.releases import ReleaseService

SHARED = json.loads(
    (Path(__file__).resolve().parents[2] / "frontend/src/test/fixtures/local-ids.json").read_text(encoding="utf-8")
)
CASES = SHARED["cases"]
TAG_NS = "tag:example.org,2026:"
# An http(s) namespace: a kept `tag:` element is foreign there (own `tag:` namespaces: `tests_scheme_namespaces.py`, Q182).
OWN_NS = "https://example.org/t/"
PREFIXES = """@prefix owl: <http://www.w3.org/2002/07/owl#> . @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix dcterms: <http://purl.org/dc/terms/> .
"""


@pytest.mark.parametrize("case", CASES, ids=lambda c: c["id"] or "empty")
def test_is_absolute_uri_follows_the_shared_list(case):
    assert is_absolute_uri(case["id"]) is case["absolute"]


@pytest.mark.parametrize("case", CASES, ids=lambda c: c["id"] or "empty")
def test_owns_follows_the_shared_list(case):
    """`UriBuilder.is_own` gives the browser's `isForeign` answer for every case."""
    assert UriBuilder.is_own(SHARED["namespace"], case["id"]) is not case["foreign"]


def test_kept_uri_filter_matches_is_absolute_uri(world):
    """The ORM filter and the Python rule pick the same local ids."""
    _, projects = world
    project = projects["private"]
    for i, case in enumerate(CASES):
        Resource.objects.create(project=project, type="owl:Class", local_id=case["id"] or f"empty{i}", data={})
    kept = set(Resource.objects.filter(KEPT_URI, project=project).values_list("local_id", flat=True))
    stored = Resource.objects.filter(project=project).values_list("local_id", flat=True)
    assert kept == {lid for lid in stored if is_absolute_uri(lid)}
    assert kept >= {c["id"] for c in CASES if c["absolute"]}


def test_no_notation_is_an_address():
    """Strict and legacy notations never contain `:` (a scheme needs one), so none turns into a full address."""
    assert ":" not in ALPHABET
    assert STRICT.fullmatch("A:B234") is None
    assert LEGACY.fullmatch(":") is None


def tag_ontology() -> bytes:
    return (
        PREFIXES + f'<{OWN_NS}onto> a owl:Ontology ; dcterms:title "T"@en ; owl:versionInfo "1" ; '
        "dcterms:license <https://creativecommons.org/licenses/by/4.0/> .\n"
        f'<{TAG_NS}Painting> a owl:Class ; rdfs:label "Painting"@en .\n'
        f'<{OWN_NS}Frame> a owl:Class ; rdfs:label "Frame"@en .\n'
    ).encode()


def test_a_tag_element_is_own_only_inside_its_namespace():
    element = f"{TAG_NS}Painting"
    assert UriBuilder.is_own(TAG_NS, element)
    assert not UriBuilder.is_own("tag:example.org,2027:", element)
    assert not UriBuilder.is_own(OWN_NS, element)


def test_a_tag_element_keeps_its_address_through_import_release_and_export(world, no_network):
    users, _ = world
    project, _ = OntologyImportService(users["owner"]).run(
        tag_ontology(), "t.ttl", "tagged", "continued", namespace=OWN_NS, addresses="file"
    )
    element, own = f"{TAG_NS}Painting", f"{OWN_NS}Frame"
    assert set(Resource.objects.filter(project=project).values_list("local_id", flat=True)) == {element, own}
    uris = UriBuilder()
    assert not uris.owns(project, element) and uris.owns(project, own)
    assert uris.resource_uri(Resource.objects.get(project=project, local_id=element)) == element
    release = ReleaseService(users["owner"]).create(project, "2")
    assert set(ReleaseService.resources_by_uri(release)) == {element, own}
    for content in (ProjectContent.live(project), ProjectContent.of_release(release)):
        g = Graph().parse(data=OntologyExport(content).body("ttl"), format="turtle")
        assert URIRef(element) in set(g.subjects(RDF.type, OWL.Class))
        assert not any(str(s).startswith(OWN_NS + "tag:") for s in g.subjects())
