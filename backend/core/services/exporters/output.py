"""The output layer every RDF writer shares (WP-036 D1): download formats, prefixes, serialisation, file names and the export
cache. What a writer puts into its graph stays its own (records, SHACL profiles, entries of vocabularies and ontologies)."""

import hashlib
from collections.abc import Callable
from dataclasses import dataclass

from django.core.cache import cache
from rdflib import RDFS, Graph, Namespace
from rdflib.namespace import DCTERMS, OWL, SH, SKOS, XSD

from core.services.importers.mapping_header import VANN
from core.services.importers.shacl_fields import CFY, DASH

CRM = Namespace("http://www.cidoc-crm.org/cidoc-crm/")


@dataclass(frozen=True)
class Format:
    rdflib: str | None  # None: not an RDF serialisation (CSV)
    content_type: str
    extension: str


FORMATS = {
    "ttl": Format("turtle", "text/turtle", "ttl"),
    "jsonld": Format("json-ld", "application/ld+json", "jsonld"),
    "xml": Format("xml", "application/rdf+xml", "rdf"),  # RDF/XML for Protégé and older tools (WP-179 D1)
    "csv": Format(None, "text/csv", "csv"),
}
NAMESPACES = {
    "cfy": CFY,
    "crm": CRM,
    "dash": DASH,
    "dcterms": DCTERMS,
    "owl": OWL,
    "rdfs": RDFS,
    "sh": SH,
    "skos": SKOS,
    "vann": VANN,
    "xsd": XSD,
}
CACHE_SECONDS = 600  # WP-080 D3


class RdfOutput:
    """A graph with its prefixes: shared ones by name (`NAMESPACES`), own ones (`record`, `shape`) by namespace."""

    def __init__(self, *shared: str, **own: str):
        self.graph = Graph()
        for prefix in shared:
            self.graph.bind(prefix, NAMESPACES[prefix])
        for prefix, namespace in own.items():
            self.graph.bind(prefix, Namespace(namespace))

    def serialize(self, fmt: str) -> str:
        return self.graph.serialize(format=FORMATS[fmt].rdflib)

    @staticmethod
    def file_name(fmt: str, *parts: str, kind: str | None = None) -> str:
        """`slug[-version][.kind].ext` (WP-047 D2: `kur-form-0.4.shacl.ttl`); the parts are validated slugs, notations and
        versions only and `kind` one of the writers' names, so they need no further encoding."""
        stem = "-".join(part.replace("/", "-") for part in parts)
        return ".".join([stem, *([kind] if kind else []), FORMATS[fmt].extension])


class ExportCache:
    """Exports and reports, built once per key for 10 minutes in the cache shared by all workers. Callers build the service from
    `ProjectService.get` first (read permission), so a cached body is never served past it."""

    @staticmethod
    def key(scope: str, *parts) -> str:
        """`parts`: every input of the body (project state, URI, format)."""
        return f"{scope}:" + hashlib.sha256(repr(parts).encode()).hexdigest()

    @staticmethod
    def get_or_set(key: str, build: Callable[[], object]):
        return cache.get_or_set(key, build, CACHE_SECONDS)
