"""WP-214 task 2 (spike): alignment rules as data. Three rules that tie a form to the data model, as SHACL-SPARQL shapes over
one in-memory rdflib graph (the stored shapes and the ontology with the releases it builds on; no triple store, ADR-0001):
- `profile.domain`: the step property fits the class of its node shape (its domain, or for an inverse step its range, is the class
  or one of its superclasses; a property without one fits);
- `profile.range`: the step's `sh:class` is (a subclass of) the property's range (inverse step: domain);
- `profile.value_kind`: a datatype field (`sh:datatype`) sits on a datatype property, a class (`sh:class`) on an object property.
The class of a node shape: its `sh:targetClass` (a root shape) or the `sh:class` of the property shape that nests it.
The error code is an annotation on the constraint (`cfy:code`, ADR-0027); `{?param}` placeholders become its `params`.
One rule per direction with fixed predicates: a variable predicate (`?p ?side ?d`) and outer variables inside `NOT EXISTS` made
rdflib's SPARQL both wrong (no substitution in nested groups) and slow (2 minutes for KuR).
"""

import time
from dataclasses import dataclass

from pyshacl import validate
from rdflib import Graph, URIRef
from rdflib.namespace import SH

CFY_CODE = URIRef("https://www.w3id.org/conserfairy/ns/profile#code")
OWNER = """?owner sh:property $this .
  { ?owner sh:targetClass ?cls } UNION { ?parent sh:node ?owner ; sh:class ?cls . FILTER isBlank(?owner) }"""
FORWARD, INVERSE = "$this sh:path ?p . FILTER isIRI(?p)", "$this sh:path/sh:inversePath ?p ."
UNION = "/(owl:unionOf/rdf:rest*/rdf:first)?"


def _fits(side: str, cls: str) -> str:
    """A property without `side` fits every class; else one listed class is `cls` or one of its superclasses."""
    return f"FILTER EXISTS {{ ?p {side} ?any }} FILTER NOT EXISTS {{ ?p {side}{UNION} ?d . {cls} rdfs:subClassOf* ?d }}"


RULES_TABLE = [
    (
        "DomainRule",
        "profile.domain",
        "{?p} does not describe {?cls}",
        f"{OWNER} {FORWARD} {_fits('rdfs:domain', '?cls')}",
    ),
    (
        "DomainInverseRule",
        "profile.domain",
        "{?p} does not point to {?cls}",
        f"{OWNER} {INVERSE} {_fits('rdfs:range', '?cls')}",
    ),
    (
        "RangeRule",
        "profile.range",
        "{?cls} is not a value of {?p}",
        f"{FORWARD} ?p a owl:ObjectProperty . $this sh:class ?cls . {_fits('rdfs:range', '?cls')}",
    ),
    (
        "RangeInverseRule",
        "profile.range",
        "{?cls} is not described by {?p}",
        f"{INVERSE} $this sh:class ?cls . {_fits('rdfs:domain', '?cls')}",
    ),
    (
        "ValueKindRule",
        "profile.value_kind",
        "{?p} holds {?cls}, the field does not",
        f"""{FORWARD}
  {{ $this sh:datatype ?dt . ?p a owl:ObjectProperty . BIND("things" AS ?cls) }}
  UNION {{ $this sh:class ?c . ?p a owl:DatatypeProperty . BIND("text, numbers or dates" AS ?cls) }}""",
    ),
]
PREFIXES = """@prefix sh: <http://www.w3.org/ns/shacl#> .
@prefix cfy: <https://www.w3id.org/conserfairy/ns/profile#> .
@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
cfy:prefixes sh:declare
  [ sh:prefix "sh" ; sh:namespace "http://www.w3.org/ns/shacl#"^^xsd:anyURI ],
  [ sh:prefix "owl" ; sh:namespace "http://www.w3.org/2002/07/owl#"^^xsd:anyURI ],
  [ sh:prefix "rdf" ; sh:namespace "http://www.w3.org/1999/02/22-rdf-syntax-ns#"^^xsd:anyURI ],
  [ sh:prefix "rdfs" ; sh:namespace "http://www.w3.org/2000/01/rdf-schema#"^^xsd:anyURI ] .
"""


def rules_turtle() -> str:
    shapes = [
        f"""cfy:{name} a sh:NodeShape ; sh:targetSubjectsOf sh:path ;
  sh:sparql [ cfy:code "{code}" ; sh:message "{message}" ; sh:prefixes cfy:prefixes ;
    sh:select \"\"\"SELECT $this ?p ?cls WHERE {{ {where} }}\"\"\" ] ."""
        for name, code, message, where in RULES_TABLE
    ]
    return PREFIXES + "\n".join(shapes)


@dataclass(frozen=True)
class Finding:
    code: str
    path: str
    message: str


class AlignmentCheck:
    def __init__(self):
        self.rules = Graph().parse(data=rules_turtle(), format="turtle")
        self.seconds = 0.0

    def run(self, shapes: Graph, ontology: Graph) -> list[Finding]:
        data = shapes + ontology
        start = time.perf_counter()
        _, report, _ = validate(data, shacl_graph=self.rules, advanced=True, inference="none", allow_warnings=True)
        self.seconds = time.perf_counter() - start
        found = set()
        for result in report.subjects(SH.resultSeverity, None):
            code = self.rules.value(report.value(result, SH.sourceConstraint), CFY_CODE)
            path = data.value(report.value(result, SH.focusNode), SH.path)
            path = data.value(path, SH.inversePath) or path
            found.add(Finding(str(code), str(path), str(report.value(result, SH.resultMessage))))
        return sorted(found, key=lambda f: (f.code, f.path, f.message))
