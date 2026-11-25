"""An ontology → OWL (Turtle, JSON-LD, RDF/XML) (WP-179, ADR-0029, ADR-0032).

The `owl:Ontology` header from the project (title, licence, …; `owl:versionInfo` and `owl:versionIRI` of a release; a kept prose
`versionInfo` stays as it is), `owl:imports <version IRI>` of every built-on release (D3). Own elements carry every stored
registry field (D2, `ResourceRdfWriter`); a domain or range of two or more classes is one `[ a owl:Class ; owl:unionOf (…) ]`
(ADR-0029 § 5), `owl:inverseOf` is written as stored, on one side only (§ 6). Foreign elements, outside the project's namespace
(ADR-0032 § 2), are only declared by their type (D4): they are defined at their source, whose version the header pins. A frozen
project has no namespace of its own (it mints nothing): it exports its stored file state, every entry as own and without
`vann:preferredNamespaceUri` (Q165). The OWL importer reads the file back to the same elements (`OwlMapper`).
"""

from rdflib import RDF, RDFS, BNode, Literal, URIRef
from rdflib.collection import Collection
from rdflib.namespace import OWL

from core.models import Project
from core.schemas.owl import ONTOLOGY as ONTOLOGY_TYPE
from core.services.exporters.output import RdfOutput
from core.services.exporters.resources import ProjectContent, ResourceRdfWriter
from core.services.headers import ONTOLOGY, ProjectHeaderService
from core.services.identifiers import UriBuilder
from core.services.importers.mapping_header import VANN

CLASS_LISTS = {"domain": RDFS.domain, "range": RDFS.range}


class OntologyExport:
    FORMATS = ("ttl", "jsonld", "xml")
    NAME = "owl"  # the kind in the file name (WP-047 D2)

    def __init__(self, content: ProjectContent):
        self.content = content
        self.frozen = content.fields.get("origin") == Project.Origin.FROZEN

    def body(self, fmt: str, header: bool = True) -> str:
        """`header=False`: the elements only, without the `owl:Ontology` node (one entry, WP-212)."""
        output = RdfOutput("owl", "rdfs", "dcterms", "skos", "vann", "crm")
        self.graph = output.graph
        self.writer = ResourceRdfWriter(output, self.content.namespace, self._class_lists, frozenset(CLASS_LISTS))
        if header:
            self._header()
        for row in self.content.rows:
            if self.frozen or UriBuilder.is_own(self.content.namespace, row["local_id"]):
                self.writer.add(row)
            else:
                self.graph.add((self.writer.uri(row["local_id"]), RDF.type, URIRef(row["type"])))
        return output.serialize(fmt)

    def _header(self) -> None:
        g, content, ontology = self.graph, self.content, URIRef(self.content.uri)
        header = ProjectHeaderService(ONTOLOGY).data_of(content.fields)
        g.add((ontology, RDF.type, OWL.Ontology))
        self.writer.describe(ontology, ONTOLOGY_TYPE, header)
        if not self.frozen:
            g.add((ontology, VANN.preferredNamespaceUri, Literal(content.namespace)))
        if content.version and "versionInfo" not in header:
            g.add((ontology, OWL.versionInfo, Literal(content.version)))
        if content.version_iri:
            g.add((ontology, OWL.versionIRI, URIRef(content.version_iri)))
        for iri in content.imports:
            g.add((ontology, OWL.imports, URIRef(iri)))

    def _class_lists(self, element: URIRef, row: dict) -> None:
        """One class as it is, two or more as one union (a list of union meaning, ADR-0029 § 5)."""
        data = row.get("data") or {}
        for name, predicate in CLASS_LISTS.items():
            classes = [c for c in map(self.writer.reference, data.get(name) or []) if c is not None]
            if len(classes) == 1:
                self.graph.add((element, predicate, classes[0]))
            elif classes:
                union, members = BNode(), BNode()
                Collection(self.graph, members, classes)
                self.graph.add((union, RDF.type, OWL.Class))
                self.graph.add((union, OWL.unionOf, members))
                self.graph.add((element, predicate, union))
