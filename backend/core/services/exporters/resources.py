"""Entries of vocabularies and ontologies → RDF (WP-036 D1, ADR-0012, ADR-0016, ADR-0001: RDF is always derived).

Every stored registry field of the entry's type becomes its predicate: language maps → language-tagged literals (`und` untagged, as
the importers read them), references → URIs, agents → their ORCID URI or name. Derived properties (ADR-0011) are the kind's
additions, passed in. Deprecated entries are `owl:deprecated` with `dct:isReplacedBy` (ADR-0004). Rows are live `Resource` values or
the `resources` of a release snapshot (`local_id`, `type`, `status`, `replaced_by`, `data`), so both write the same.
"""

from collections.abc import Callable, Iterator
from dataclasses import dataclass

from rdflib import RDF, Literal, URIRef
from rdflib.namespace import DCTERMS, OWL

from core.models import Project, Release, Resource
from core.schemas.registry import PropertyInfo, registry
from core.services.exporters.output import RdfOutput
from core.services.identifiers import UriBuilder, is_valid_iri
from core.services.releases import PROJECT_FIELDS, ReleaseService

ORCID = "https://orcid.org/"
ROW_FIELDS = ("local_id", "type", "status", "replaced_by", "data")


@dataclass(frozen=True)
class ProjectContent:
    """What an export of a vocabulary or ontology reads: the project as it is now, or a release's snapshot exactly."""

    fields: dict  # the project fields a snapshot keeps (`PROJECT_FIELDS`)
    rows: list[dict]  # sorted by local_id
    namespace: str
    uri: str  # the scheme/ontology URI
    version: str | None = None
    version_iri: str | None = None

    @classmethod
    def live(cls, project: Project) -> "ProjectContent":
        uris = UriBuilder()
        rows = Resource.objects.filter(project=project).order_by("local_id").values(*ROW_FIELDS)
        fields = {name: getattr(project, name) for name in PROJECT_FIELDS}
        return cls(fields, list(rows), uris.project_namespace(project), uris.project_uri(project))

    @classmethod
    def of_release(cls, release: Release) -> "ProjectContent":
        fields, namespace = release.snapshot["project"], ReleaseService.namespace(release)
        uri = fields.get("uri") or UriBuilder.namespace_uri(namespace)
        version_iri = UriBuilder().version_uri(release)
        return cls(fields, release.snapshot["resources"], namespace, uri, release.version, version_iri)


class ResourceRdfWriter:
    """Writes into `output`; entry URIs are kept URIs or local ids under `namespace` (the project's or the release's, ADR-0020)."""

    def __init__(self, output: RdfOutput, namespace: str, additions: Callable[[URIRef, dict], None] | None = None):
        self.graph = output.graph
        self.namespace = namespace
        self.additions = additions

    def uri(self, local_id: str) -> URIRef:
        return URIRef(ReleaseService.uri_in(self.namespace, local_id))

    def reference(self, value) -> URIRef | None:
        """`{ref}` → the entry's URI, `{uri}` → that URI; anything else (never stored, ADR-0018) → nothing."""
        ref, uri = (value.get("ref"), value.get("uri")) if isinstance(value, dict) else (None, None)
        iri = str(self.uri(ref)) if isinstance(ref, str) else uri
        return URIRef(iri) if isinstance(iri, str) and is_valid_iri(iri) else None

    def add(self, row: dict) -> URIRef | None:
        """One entry; a type without registry model (none is stored today) is left out."""
        if row["type"] not in registry.types():
            return None
        subject = self.uri(row["local_id"])
        self.graph.add((subject, RDF.type, URIRef(row["type"])))
        self.describe(subject, row["type"], row.get("data") or {})
        if row.get("status") == "deprecated":
            self.graph.add((subject, OWL.deprecated, Literal(True)))
            replacement = self.reference(row.get("replaced_by"))
            if replacement is not None:
                self.graph.add((subject, DCTERMS.isReplacedBy, replacement))
        if self.additions is not None:
            self.additions(subject, row)
        return subject

    def describe(self, subject, type_iri: str, data: dict) -> None:
        """The stored registry fields of `data` (an entry, or a project header such as the concept scheme)."""
        for prop in registry.properties(type_iri):
            value = data.get(prop.name)
            if prop.derived or value is None:
                continue
            for obj in self._objects(prop, value):
                self.graph.add((subject, URIRef(prop.iri), obj))

    def _objects(self, prop: PropertyInfo, value) -> Iterator:
        if prop.lang:
            for lang, texts in value.items() if isinstance(value, dict) else ():
                for text in texts if isinstance(texts, list) else [texts]:
                    yield Literal(str(text), lang=None if lang == "und" else lang)
            return
        for item in value if prop.multi and isinstance(value, list) else [value]:
            obj = self._object(prop, item)
            if obj is not None:
                yield obj

    def _object(self, prop: PropertyInfo, item):
        if prop.kind == "ref":
            return self.reference(item)
        if prop.kind == "uri":
            return URIRef(item) if isinstance(item, str) and is_valid_iri(item) else None
        if prop.kind == "agent":
            if not isinstance(item, dict):
                return None
            return URIRef(ORCID + item["orcid"]) if item.get("orcid") else Literal(str(item.get("name", "")))
        return Literal(str(item))
