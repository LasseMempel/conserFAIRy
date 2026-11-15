"""OWL/RDFS graph → ontology header, classes, properties and an import report (WP-015, docs/import-formats.md § OWL ontology).

Strict (Q27) like the SKOS import; missing domain/range are only reported (Q28). A domain or range is a named class or an
`owl:unionOf` of named classes (a list, ADR-0029 § 5). Other axioms the app does not model (restrictions,
class expressions, characteristics, disjointness, …) are ignored and counted by kind (ADR-0014). `owl:inverseOf` and equivalences
between named elements are kept (WP-133); with a blank node as object they stay ignored axioms. `owl:imports` are listed, never fetched.
"""

from collections import Counter

from rdflib import RDF, RDFS, BNode, Literal, URIRef
from rdflib.namespace import DC, DCTERMS, OWL, XSD

from core.schemas.owl import DATATYPE_PROPERTY, MAX_UNION, OBJECT_PROPERTY, ONTOLOGY, OWL_CLASS, OntologyHeader
from core.schemas.registry import compact
from core.services.importers.mapping import MAX_LISTED, VANN, MappedImport, RdfMapper
from core.services.profile_tree import local_name

CLASS_TYPES = {OWL.Class, RDFS.Class}
PROPERTY_TYPES = {OWL.ObjectProperty, OWL.DatatypeProperty, RDF.Property}
# Read by the importer itself: neither stored as data nor reported as unknown.
HANDLED_ELEMENT = {RDF.type, OWL.deprecated, DCTERMS.isReplacedBy}
HANDLED_ONTOLOGY = {
    RDF.type,
    OWL.imports,
    OWL.versionInfo,
    OWL.versionIRI,
    DCTERMS.rights,
    VANN.preferredNamespaceUri,
    RDFS.label,
    DC.title,
}
# Predicates of axioms the app does not model (ADR-0014): ignored and counted.
AXIOMS = {
    OWL.disjointWith,
    OWL.disjointUnionOf,
    OWL.complementOf,
    OWL.unionOf,
    OWL.intersectionOf,
    OWL.oneOf,
    OWL.hasKey,
    OWL.propertyDisjointWith,
    OWL.propertyChainAxiom,
}
REFERENCE_FIELDS = (
    "subClassOf",
    "subPropertyOf",
    "domain",
    "range",
    "inverseOf",
    "equivalentClass",
    "equivalentProperty",
)
CLASS_LISTS = {RDFS.domain: "domain", RDFS.range: "range"}  # read by `_class_lists`, not by the generic value mapping


class OwlMapper(RdfMapper):
    def __init__(self, graph, release: bool = True):
        """release: the import creates a base release, so `owl:versionInfo` must be a valid version."""
        super().__init__(graph)
        self.release = release
        self.ignored: Counter[str] = Counter()
        self.rdfs_terms = 0
        self.unions: Counter[str] = Counter()

    # --- entry point -------------------------------------------------------------
    def map(self) -> MappedImport:
        ontology = self.single_subject(
            OWL.Ontology, "owl:Ontology", missing_code="import.ontology_missing", several_code="import.ontology_several"
        )
        types = self._element_types()
        self.elements = set(types)
        version = self.version(ontology, required=self.release)
        header = self._header(ontology)
        items = [
            (type_iri, str(e), self._element_values(e, type_iri))
            for e, type_iri in sorted(types.items(), key=lambda pair: str(pair[0]))
        ]
        for element in self.elements:
            for predicate in set(self.graph.predicates(element)) & AXIOMS:
                self.ignored[compact(str(predicate))] += 1
        deprecations = self.deprecations()
        version_iri = self.version_iri(ontology, required=self.release)
        if self.errors:
            raise self.rejected()
        namespace = self.detected_namespace(ontology)
        imports = sorted(str(o) for o in self.graph.objects(ontology, OWL.imports) if isinstance(o, URIRef))
        report = self._report(ontology, items, deprecations, version, namespace, imports) | {"version_iri": version_iri}
        return MappedImport(
            str(ontology), header, items, deprecations, version, namespace, report, imports, version_iri=version_iri
        )

    # --- elements ----------------------------------------------------------------
    def _element_types(self) -> dict[URIRef, str]:
        """Each named class or property → its stored type; anonymous class expressions are ignored axioms."""
        result: dict[URIRef, str] = {}
        candidates = {s for t in CLASS_TYPES | PROPERTY_TYPES for s in self.graph.subjects(RDF.type, t)}
        for subject in sorted(candidates, key=str):
            stated = set(self.graph.objects(subject, RDF.type))
            if isinstance(subject, BNode):  # counted where it is used (skip)
                continue
            if stated & CLASS_TYPES and stated & PROPERTY_TYPES:
                self.fail("owl.class_and_property", f"{subject}: is typed as a class and as a property", subject)
                continue
            if {OWL.ObjectProperty, OWL.DatatypeProperty} <= stated:
                self.fail(
                    "owl.two_property_kinds", f"{subject}: is typed as an object and as a datatype property", subject
                )
                continue
            for extra in stated - CLASS_TYPES - PROPERTY_TYPES - {OWL.NamedIndividual}:
                self.ignored[compact(str(extra))] += 1  # e.g. owl:FunctionalProperty, owl:TransitiveProperty
            result[subject] = self._stored_type(subject, stated)
        return result

    def _stored_type(self, subject: URIRef, stated: set) -> str:
        if stated & CLASS_TYPES:
            self.rdfs_terms += OWL.Class not in stated
            return OWL_CLASS
        if OWL.ObjectProperty in stated:
            return OBJECT_PROPERTY
        if OWL.DatatypeProperty in stated:
            return DATATYPE_PROPERTY
        self.rdfs_terms += 1  # rdf:Property: kind from its range
        ranges = set(self.graph.objects(subject, RDFS.range))
        literal = any(r == RDFS.Literal or str(r).startswith(str(XSD)) for r in ranges)
        return DATATYPE_PROPERTY if literal else OBJECT_PROPERTY

    def _element_values(self, element: URIRef, type_iri: str) -> dict:
        if type_iri == OWL_CLASS:
            return self.values(element, type_iri, HANDLED_ELEMENT | AXIOMS)
        handled = HANDLED_ELEMENT | AXIOMS | set(CLASS_LISTS) | {OWL.inverseOf}
        return self.values(element, type_iri, handled) | self._class_lists(element) | self._inverse(element)

    def _inverse(self, element: URIRef) -> dict:
        """At most one `owl:inverseOf` (D3), naming a property: a class or another typed non-property is refused."""
        named = [
            obj
            for obj in sorted(self.graph.objects(element, OWL.inverseOf), key=str)
            if not self.skip(element, None, obj)
        ]
        if len(named) > 1:
            self.fail("owl.inverse_several", f"{element} inverseOf: more than one inverse property", element)
            return {}
        if not named:
            return {}
        target = named[0]
        if isinstance(target, Literal):
            self.fail(
                "import.literal_not_iri",
                f"{element} inverseOf: {str(target)[:60]!r} is a literal, an IRI is required",
                element,
                property="inverseOf",
            )
            return {}
        stated = set(self.graph.objects(target, RDF.type)) - {OWL.NamedIndividual}
        if stated and not stated & PROPERTY_TYPES:
            self.fail(
                "owl.inverse_not_property",
                f"{element} inverseOf: {target} is not a property",
                element,
                target=str(target),
            )
            return {}
        return {"inverseOf": self.reference(target)}

    def _class_lists(self, element: URIRef) -> dict:
        """domain/range as lists: one named class, or one `owl:unionOf` of named classes. Several statements mean intersection
        in RDFS and are refused; other class expressions are ignored axioms."""
        data = {}
        for predicate, name in CLASS_LISTS.items():
            found = []
            for obj in sorted(self.graph.objects(element, predicate), key=str):
                if isinstance(obj, Literal):
                    self.fail(
                        "import.literal_not_iri",
                        f"{element} {name}: {str(obj)[:60]!r} is a literal, an IRI is required",
                        element,
                        property=name,
                    )
                elif isinstance(obj, URIRef):
                    found.append([obj])
                elif (members := self._union(element, name, obj)) is not None:
                    found.append(members)
                    self.unions[name] += 1
            if len(found) > 1:
                self.fail(
                    "import.value_twice",
                    f"{element} {name}: more than one value (several classes: owl:unionOf)",
                    element,
                    property=name,
                )
            elif found:
                data[name] = [self.reference(member) for member in found[0]]
        return data

    def _union(self, element: URIRef, name: str, node: BNode) -> list[URIRef] | None:
        """The named classes of a blank node that is exactly `[ owl:unionOf (A B …) ]`; None (counted as ignored) otherwise."""
        head = self.graph.value(node, OWL.unionOf)
        extra = set(self.graph.predicate_objects(node)) - {
            (RDF.type, OWL.Class),
            (RDF.type, RDFS.Class),
            (OWL.unionOf, head),
        }
        members = self._rdf_list(head) if head is not None and not extra else None
        if members is not None and len(members) > MAX_UNION:
            self.fail(
                "owl.union_too_long",
                f"{element} {name}: owl:unionOf lists more than {MAX_UNION} classes",
                element,
                property=name,
                max=MAX_UNION,
            )
            return None
        if members is None or not members or not all(isinstance(m, URIRef) for m in members):
            self.skip(element, None, node)
            return None
        return members

    def _rdf_list(self, head) -> list | None:
        """The items of a well-formed RDF list (each node one rdf:first, one rdf:rest), at most MAX_UNION + 1 read; None otherwise."""
        items, seen, node = [], set(), head
        while node != RDF.nil:
            if len(items) > MAX_UNION:
                return items  # too long: refused by the caller
            if not isinstance(node, BNode) or node in seen:
                return None
            seen.add(node)
            firsts, rests = list(self.graph.objects(node, RDF.first)), list(self.graph.objects(node, RDF.rest))
            if len(firsts) != 1 or len(rests) != 1:
                return None
            items.append(firsts[0])
            node = rests[0]
        return items

    def skip(self, subject, predicate, obj) -> bool:
        """A class expression (restriction, intersection, …) as superclass, domain or range is an ignored axiom, not an error."""
        if not isinstance(obj, BNode):
            return False
        kind = self.graph.value(obj, RDF.type)
        self.ignored[compact(str(kind)) if kind is not None else "anonymous class expression"] += 1
        return True

    def _header(self, ontology: URIRef) -> dict:
        """dcterms:title, else dc:title or rdfs:label, else the ontology's short name (`crmsci`, as it is) as the title. A prose
        owl:versionInfo whose version came from owl:versionIRI is kept as text (ADR-0029 § 1, WP-120 D3)."""
        if (ontology, DCTERMS.title, None) not in self.graph:
            for predicate in (DC.title, RDFS.label):
                for literal in self.graph.objects(ontology, predicate):
                    if isinstance(literal, Literal):
                        self.graph.add((ontology, DCTERMS.title, literal))
                if (ontology, DCTERMS.title, None) in self.graph:
                    break
        if (ontology, DCTERMS.title, None) not in self.graph and (short := local_name(str(ontology))):
            self.graph.add((ontology, DCTERMS.title, Literal(short)))
        handled = HANDLED_ONTOLOGY - {OWL.versionInfo} if self.version_source == "versionIRI" else HANDLED_ONTOLOGY
        return self.header(ontology, ONTOLOGY, OntologyHeader, handled)

    # --- report ------------------------------------------------------------------
    @staticmethod
    def _as_list(value) -> list:
        return value if isinstance(value, list) else [] if value is None else [value]

    def _report(self, ontology: URIRef, items, deprecations, version: str, namespace: str | None, imports) -> dict:
        counts = Counter(type_iri for type_iri, _, _ in items)
        properties = [(lid, data) for type_iri, lid, data in items if type_iri != OWL_CLASS]
        external = sorted(
            {
                ref["uri"]
                for _, _, data in items
                for name in REFERENCE_FIELDS
                for ref in self._as_list(data.get(name))
                if "uri" in ref
            }
        )
        subjects = Counter(
            compact(str(t))
            for s in set(self.graph.subjects()) - self.elements - {ontology}
            if isinstance(s, URIRef)
            for t in self.graph.objects(s, RDF.type)
        )
        return {
            "ontology": str(ontology),
            "classes": counts[OWL_CLASS],
            "object_properties": counts[OBJECT_PROPERTY],
            "datatype_properties": counts[DATATYPE_PROPERTY],
            "deprecated": len(deprecations),
            "rdfs_terms": self.rdfs_terms,
            "version": version,
            "version_source": self.version_source,
            "detected_namespace": namespace,
            "license": self.license_report(ontology, "ontology"),
            "imports": [{"iri": iri, "status": "unresolved"} for iri in imports],  # resolved by the service
            "external_terms": external[:MAX_LISTED],
            "external_terms_total": len(external),
            "properties_without_domain": [lid for lid, data in properties if "domain" not in data][:MAX_LISTED],
            "properties_without_range": [lid for lid, data in properties if "range" not in data][:MAX_LISTED],
            "union_domains": self.unions["domain"],
            "union_ranges": self.unions["range"],
            "elements_without_label": sum(1 for _, _, data in items if not data.get("label")),
            "ignored_axioms": dict(self.ignored.most_common()),
            "ignored_subjects": dict(subjects.most_common(50)),
            **self.common_report(),
        }
