"""WP-215 task 3 (spike): a LinkML schema for today's entry JSON of SKOS concepts and OWL classes/properties, built from the
property registry (ADR-0016), and the stored rows expanded with its generated context.

LinkML has no language map, so a language field is a slot of range `Any` (its `{lang: text}` object is what is stored); a `ref`
field is a reference (range: the class of its target), so its value must be the target's IRI, not today's `{ref}` / `{uri}`
object. The converter turns `{ref}` / `{uri}` into IRIs (our mapping) and leaves language maps as they are, to measure them.
"""

from collections import Counter
from dataclasses import dataclass, field

from rdflib import Graph
from rdflib.namespace import OWL, RDFS, SKOS

from core.schemas.registry import registry
from core.services.releases import ReleaseService
from spikes.jsonld.compare import expand
from spikes.linkml.schema import PREFIXES, class_name

TYPES = (str(SKOS.Concept), str(OWL.Class), str(OWL.ObjectProperty), str(OWL.DatatypeProperty))
TARGET = {"broader": "Concept", "related": "Concept", "subClassOf": "Class", "equivalentClass": "Class"}


class RegistryToLinkml:
    def __init__(self, schema_id: str, types: tuple[str, ...] = TYPES):
        self.schema_id, self.types = schema_id, types
        self.gaps: Counter = Counter()

    def build(self) -> dict:
        classes = {"Any": {"class_uri": "linkml:Any"}, "Resource": {"class_uri": str(RDFS.Resource)}}
        for type_iri in self.types:
            name = class_name(type_iri.rsplit("#", 1)[-1].rsplit("/", 1)[-1])
            classes[name] = {"class_uri": type_iri, "attributes": self._attributes(type_iri)}
        return {
            "id": self.schema_id,
            "name": "entries",
            "prefixes": PREFIXES,
            "imports": ["linkml:types"],
            "default_prefix": self.schema_id,
            "default_range": "string",
            "classes": classes,
        }

    def _attributes(self, type_iri: str) -> dict:
        attributes = {"id": {"identifier": True, "range": "uriorcurie"}}
        for prop in registry.properties(type_iri):
            if prop.derived:  # ADR-0011: never stored; LinkML generators derive nothing either
                self.gaps["derived property (export adds it)"] += 1
                continue
            slot = {"slot_uri": prop.iri}
            if prop.multi:
                slot["multivalued"] = True
            if prop.lang:
                self.gaps["language map (no LinkML form)"] += 1
                slot["range"] = "Any"
            elif prop.kind == "ref":
                slot["range"] = TARGET.get(prop.name, "Resource")
            elif prop.kind == "uri":
                slot["range"] = "uri"
            attributes[prop.name] = slot
        return attributes


@dataclass
class LinkmlEntries:
    """A stored row → the document the LinkML schema describes (`{ref}` / `{uri}` → IRI); what does not fit is counted."""

    namespace: str
    dropped: Counter = field(default_factory=Counter)

    def convert(self, row: dict) -> dict:
        doc = {"id": ReleaseService.uri_in(self.namespace, row["local_id"]), "@type": row["type"]}
        props = {p.name: p for p in registry.properties(row["type"]) if not p.derived}
        for name, value in (row.get("data") or {}).items():
            prop = props.get(name)
            if prop is None or value is None:
                continue
            doc[name] = self._value(prop, value)
        if row.get("status") == "deprecated":  # no slot: deprecation lives in row columns today
            self.dropped["deprecation (row columns)"] += 1
        return doc

    def _value(self, prop, value):
        if prop.kind != "ref":
            return value
        values = value if isinstance(value, list) else [value]
        iris = [self._iri(v) for v in values]
        return iris if isinstance(value, list) else iris[0]

    def _iri(self, value):
        if isinstance(value, dict) and "ref" in value:
            return ReleaseService.uri_in(self.namespace, value["ref"])
        if isinstance(value, dict) and "uri" in value:
            return value["uri"]
        self.dropped["ref value of another shape"] += 1
        return value


@dataclass
class EntryComparison:
    today: int  # triples of today's export
    linkml: int  # triples of the stored rows expanded with the generated context
    shared: int
    only_today: Counter  # by predicate local name
    only_linkml: Counter


def compare_entries(content, export, context: dict) -> EntryComparison:
    """Every SKOS/OWL entry of `content` (a `ProjectContent`) expanded with `context`, against today's Turtle export."""
    today = Graph().parse(data=export(content).body("ttl"), format="turtle")
    entries, expanded = LinkmlEntries(content.namespace), Graph()
    for row in (r for r in content.rows if r["type"] in TYPES):
        expanded += expand(entries.convert(row), context)

    def by_predicate(graph) -> Counter:
        return Counter(str(p).rsplit("/", 1)[-1].rsplit("#", 1)[-1] for _, p, _ in graph)

    return EntryComparison(
        len(today), len(expanded), len(today & expanded), by_predicate(today - expanded), by_predicate(expanded - today)
    )
