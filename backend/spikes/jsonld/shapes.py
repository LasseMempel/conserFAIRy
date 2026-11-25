"""WP-214 task 2 (spike): a profile stored as its SHACL shapes in one fixed JSON-LD form.

`SHAPES_CONTEXT` is the fixed context (one term per predicate of the SHACL subset of docs/import-formats.md § SHACL profile);
`FixedShapes.write` turns a shapes graph into the one nested form (named nodes in `@graph`, sorted; blank nodes embedded where
they are used, which the subset allows because no blank node is shared); `read` expands it with rdflib. rdflib's own serializer
writes a flat `@graph` with `_:N…` ids and no fixed order, so it cannot be the stored form.
"""

import json

from rdflib import RDF, BNode, Graph, Literal, URIRef
from rdflib.collection import Collection

PREFIXES = {
    "sh": "http://www.w3.org/ns/shacl#",
    "cfy": "https://www.w3id.org/conserfairy/ns/profile#",
    "dash": "http://datashapes.org/dash#",
    "dcterms": "http://purl.org/dc/terms/",
    "owl": "http://www.w3.org/2002/07/owl#",
    "rdf": "http://www.w3.org/1999/02/22-rdf-syntax-ns#",
    "rdfs": "http://www.w3.org/2000/01/rdf-schema#",
    "xsd": "http://www.w3.org/2001/XMLSchema#",
}
IRI_TERMS = {
    "class": "sh:class",
    "datatype": "sh:datatype",
    "defaultShape": "cfy:defaultShape",
    "editor": "dash:editor",
    "group": "sh:group",
    "inversePath": "sh:inversePath",
    "license": "dcterms:license",
    "nesting": "cfy:nesting",
    "nodeKind": "sh:nodeKind",
    "obligation": "cfy:obligation",
    "ontology": "cfy:ontology",
    "root": "cfy:root",
    "rootShape": "cfy:rootShape",
    "scheme": "cfy:scheme",
    "select": "cfy:select",
    "severity": "sh:severity",
    "targetClass": "sh:targetClass",
}
NODE_TERMS = {
    "binding": "cfy:binding",
    "node": "sh:node",
    "path": "sh:path",
    "qualifiedValueShape": "sh:qualifiedValueShape",
}
LANG_TERMS = {"description": "sh:description", "label": "rdfs:label", "name": "sh:name", "title": "dcterms:title"}
PLAIN_TERMS = {
    "allowManual": "cfy:allowManual",
    "maxCount": "sh:maxCount",
    "minCount": "sh:minCount",
    "order": "sh:order",
    "qualifiedMaxCount": "sh:qualifiedMaxCount",
    "qualifiedMinCount": "sh:qualifiedMinCount",
    "versionInfo": "owl:versionInfo",
}
SHAPES_CONTEXT = {
    "@version": 1.1,
    **PREFIXES,
    "id": "@id",
    "type": "@type",
    **{term: {"@id": iri, "@type": "@id"} for term, iri in (IRI_TERMS | NODE_TERMS).items()},
    **{term: {"@id": iri, "@container": "@language"} for term, iri in LANG_TERMS.items()},
    **PLAIN_TERMS,
    "property": {"@id": "sh:property", "@container": "@set"},
    "in": {"@id": "sh:in", "@container": "@list"},
}


def _expand(compact: str) -> str:
    prefix, _, rest = compact.partition(":")
    return PREFIXES[prefix] + rest


TERMS = {_expand(iri): term for term, iri in (IRI_TERMS | NODE_TERMS | LANG_TERMS | PLAIN_TERMS).items()}
TERMS |= {PREFIXES["sh"] + "property": "property", PREFIXES["sh"] + "in": "in"}


class UnknownPredicate(ValueError):
    """A predicate without a term would vanish on expansion: the writer refuses it instead (risk "silently dropped keys")."""


class FixedShapes:
    def __init__(self, prefixes: dict[str, str] | None = None):
        self.prefixes = {**PREFIXES, **(prefixes or {})}  # the profile's own namespaces (shapes, ontology, units)

    def context(self) -> dict:
        return {**SHAPES_CONTEXT, **self.prefixes}

    def write(self, graph: Graph) -> dict:
        named = sorted({s for s in graph.subjects() if isinstance(s, URIRef)}, key=str)
        return {"@context": self.context(), "@graph": [self._node(graph, s) for s in named]}

    @staticmethod
    def read(doc: dict) -> Graph:
        return Graph().parse(data=json.dumps(doc), format="json-ld")

    def _node(self, graph: Graph, subject) -> dict:
        out = {"id": self._compact(subject)} if isinstance(subject, URIRef) else {}
        types = sorted(self._compact(o) for o in graph.objects(subject, RDF.type))
        if types:
            out["type"] = types[0] if len(types) == 1 else types
        for predicate in sorted({p for p in graph.predicates(subject) if p != RDF.type}, key=str):
            term = TERMS.get(str(predicate))
            if term is None:
                raise UnknownPredicate(str(predicate))
            out[term] = self._values(graph, term, list(graph.objects(subject, predicate)))
        return out

    def _values(self, graph: Graph, term: str, objects: list):
        if term in LANG_TERMS:
            return {o.language or "@none": str(o) for o in sorted(objects)}
        if term == "in":
            items = Collection(graph, objects[0])  # `in` is not IRI-typed: it lists IRIs and literals (number options)
            return [{"id": self._compact(i)} if isinstance(i, URIRef) else self._value(graph, i) for i in items]
        values = sorted((self._value(graph, o) for o in objects), key=lambda v: json.dumps(v, sort_keys=True))
        return values if term == "property" or len(values) > 1 else values[0]

    def _value(self, graph: Graph, o):
        if isinstance(o, BNode) and (o, RDF.first, None) in graph:
            return {"@list": [self._value(graph, item) for item in Collection(graph, o)]}
        if isinstance(o, BNode):
            return self._node(graph, o)
        if isinstance(o, URIRef):
            return self._compact(o)
        return o.toPython() if isinstance(o, Literal) and o.datatype else str(o)

    def _compact(self, iri) -> str:
        """The shortest prefixed form (`kur:Person`), else the full IRI."""
        best = max(
            (p for p in self.prefixes.items() if str(iri).startswith(p[1])), key=lambda p: len(p[1]), default=None
        )
        return f"{best[0]}:{str(iri)[len(best[1]) :]}" if best else str(iri)
