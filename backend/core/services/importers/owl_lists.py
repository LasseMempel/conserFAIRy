"""domain/range class lists of the OWL import (split from OwlMapper in WP-152): a named class or an `owl:unionOf` of named
classes in a well-formed RDF list (ADR-0029 § 5)."""

from rdflib import RDF, RDFS, BNode, Literal, URIRef
from rdflib.namespace import OWL

from core.schemas.owl import MAX_UNION

CLASS_LISTS = {RDFS.domain: "domain", RDFS.range: "range"}  # read by `ClassLists`, not by the generic value mapping


class ClassLists:
    """Reads the class lists of one OwlMapper's graph; problems go to the mapper (`fail`, `skip`, `unions`)."""

    def __init__(self, mapper):
        self.mapper = mapper

    def read(self, element: URIRef) -> dict:
        """domain/range as lists: one named class, or one `owl:unionOf` of named classes. Several statements mean intersection
        in RDFS and are refused; other class expressions are ignored axioms."""
        data = {}
        for predicate, name in CLASS_LISTS.items():
            found = []
            for obj in sorted(self.mapper.graph.objects(element, predicate), key=str):
                if isinstance(obj, Literal):
                    self.mapper.fail(
                        "import.literal_not_iri",
                        f"{element} {name}: {str(obj)[:60]!r} is a literal, an IRI is required",
                        element,
                        property=name,
                    )
                elif isinstance(obj, URIRef):
                    found.append([obj])
                elif (members := self._union(element, name, obj)) is not None:
                    found.append(members)
                    self.mapper.unions[name] += 1
            if len(found) > 1:
                self.mapper.fail(
                    "import.value_twice",
                    f"{element} {name}: more than one value (several classes: owl:unionOf)",
                    element,
                    property=name,
                )
            elif found:
                data[name] = [self.mapper.reference(member) for member in found[0]]
        return data

    def _union(self, element: URIRef, name: str, node: BNode) -> list[URIRef] | None:
        """The named classes of a blank node that is exactly `[ owl:unionOf (A B …) ]`; None (counted as ignored) otherwise."""
        head = self.mapper.graph.value(node, OWL.unionOf)
        extra = set(self.mapper.graph.predicate_objects(node)) - {
            (RDF.type, OWL.Class),
            (RDF.type, RDFS.Class),
            (OWL.unionOf, head),
        }
        members = self._rdf_list(head) if head is not None and not extra else None
        if members is not None and len(members) > MAX_UNION:
            self.mapper.fail(
                "owl.union_too_long",
                f"{element} {name}: owl:unionOf lists more than {MAX_UNION} classes",
                element,
                property=name,
                max=MAX_UNION,
            )
            return None
        if members is None or not members or not all(isinstance(m, URIRef) for m in members):
            self.mapper.skip(element, None, node)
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
            firsts, rests = (
                list(self.mapper.graph.objects(node, RDF.first)),
                list(self.mapper.graph.objects(node, RDF.rest)),
            )
            if len(firsts) != 1 or len(rests) != 1:
                return None
            items.append(firsts[0])
            node = rests[0]
        return items
