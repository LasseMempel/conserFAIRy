"""Records → RDF (WP-025, ADR-0001: RDF is always derived from the stored JSON).

Every record is a node under its address, typed with its class (WP-148); `{ref}` references are record URIs.
Walks the `ProfileTree` of the record's class form, the same tree that defines the record keys, so keys and path steps cannot drift. MVP model (Q42 revisits it):
inline sections and intermediate steps are blank nodes typed with their step class; inverse steps are written in their direction;
concept IRIs carry their stored labels; free text becomes a typed blank node (ADR-0021); names in text-or-URI fields and local
identifiers in references are CIDOC CRM appellations/identifiers. A header node names the profile the data conforms to.
`sameAs`/`seeAlso` become `owl:sameAs`/`rdfs:seeAlso` to the target's address only: its stored name is never written (WP-140).
"""

import re
from dataclasses import dataclass, field
from datetime import date
from decimal import Decimal

from rdflib import RDF, RDFS, BNode, Graph, Literal, Namespace, URIRef
from rdflib.namespace import DCTERMS, OWL, XSD

from core.models import Project, Release
from core.services.identifiers import UriBuilder, is_absolute_uri, is_valid_iri
from core.services.profile_schema import LINK_KEYS
from core.services.profile_tree import ProfileTree, TreeNode

CRM = Namespace("http://www.cidoc-crm.org/cidoc-crm/")
XSD_NS = str(XSD)
ISO_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
FORMATS = {"ttl": ("turtle", "text/turtle", "ttl"), "jsonld": ("json-ld", "application/ld+json", "jsonld")}


@dataclass
class Origin:
    """Where a node of the graph comes from: record id, JSON pointer and tree node (to map SHACL results back to fields)."""

    record: str
    pointer: str
    node: TreeNode
    lists: TreeNode | None = None  # the linked lists of a record (its root only)


@dataclass
class RecordRdfWriter:
    project: Project
    profile_release: Release
    graph: Graph = field(default_factory=Graph)
    origins: dict = field(default_factory=dict)
    records: dict = field(default_factory=dict)  # record URI → class IRI (the focus nodes of the SHACL report)

    def __post_init__(self):
        content = self.profile_release.snapshot["profile"]
        self.trees = {form["class"]: ProfileTree(form["fields"]) for form in content["class_forms"]}
        self.namespace = UriBuilder().project_namespace(self.project)
        self.ranges = self._ranges(content["ontology"])
        for prefix, ns in (("crm", CRM), ("dcterms", DCTERMS), ("owl", OWL), ("rdfs", RDFS), ("xsd", XSD)):
            self.graph.bind(prefix, ns)
        self.graph.bind("record", Namespace(self.namespace))

    @staticmethod
    def _ranges(ontology: dict) -> dict[str, str]:
        """Property IRI → range IRI from the ontology release the profile references (type of free-text nodes, ADR-0021);
        a list of several classes uses its first."""
        release = Release.objects.filter(project__slug=ontology["project"], version=ontology["version"]).first()
        ranges = {}
        for row in release.snapshot.get("resources", []) if release else []:
            target = next(iter((row.get("data") or {}).get("range") or []), {})
            value = target.get("uri") or target.get("ref")
            if value and is_absolute_uri(value) and is_absolute_uri(row["local_id"]):
                ranges[row["local_id"]] = value
        return ranges

    # --- entry points ------------------------------------------------------------------------------
    def record_uri(self, local_id: str) -> URIRef:
        return URIRef(self.namespace + local_id)

    def add(
        self, local_id: str, data: dict, type_iri: str, status: str | None = None, replaced_by: dict | None = None
    ) -> URIRef:
        """A record under its address, typed with its class, walked with the tree of its class form (WP-148); a record whose class
        has no class form in this release keeps only its type. A replaced record is `owl:deprecated` (WP-141, ADR-0004)."""
        subject = self.record_uri(local_id)
        self.records[subject] = type_iri
        self.graph.add((subject, RDF.type, URIRef(type_iri)))
        if status == "deprecated":
            self._deprecated(subject, replaced_by)
        tree = self.trees.get(type_iri)
        if tree is not None:
            self.origins[subject] = Origin(local_id, "", tree.root, tree.list_root)
            self._children(subject, tree.root, data, local_id, "")
            self._same(subject, tree.root, data)
        return subject

    def _deprecated(self, subject: URIRef, replaced_by: dict | None) -> None:
        self.graph.add((subject, OWL.deprecated, Literal(True)))
        ref, uri = (replaced_by.get("ref"), replaced_by.get("uri")) if isinstance(replaced_by, dict) else (None, None)
        iri = self.namespace + ref if isinstance(ref, str) else uri
        if isinstance(iri, str) and is_valid_iri(iri):
            self.graph.add((subject, DCTERMS.isReplacedBy, URIRef(iri)))

    def _same(self, subject: URIRef, root: TreeNode, data: dict) -> None:
        fields = {child.key for child in root.ordered()}
        for key, prop in LINK_KEYS.items():
            values = data.get(key) if key not in fields else None
            for value in values if isinstance(values, list) else []:
                ref, uri = (value.get("ref"), value.get("uri")) if isinstance(value, dict) else (None, None)
                iri = self.namespace + ref if isinstance(ref, str) else uri
                if isinstance(iri, str) and is_valid_iri(iri):
                    self.graph.add((subject, URIRef(prop), URIRef(iri)))

    def header(self, subjects: list[URIRef], version: str | None = None) -> None:
        """The dataset node: the documentation project (and release), the profile it conforms to, its license (D5)."""
        g, uris = self.graph, UriBuilder()
        dataset = URIRef(uris.project_uri(self.project))
        profile = URIRef(uris.project_uri(self.profile_release.project))
        g.add((dataset, DCTERMS.conformsTo, profile))
        g.add((profile, OWL.versionInfo, Literal(self.profile_release.version)))
        if self.project.license:
            g.add((dataset, DCTERMS.license, URIRef(self.project.license)))
        if version:
            g.add((dataset, OWL.versionInfo, Literal(version)))
        for subject in subjects:
            g.add((dataset, DCTERMS.hasPart, subject))

    def serialize(self, fmt: str) -> str:
        return self.graph.serialize(format=FORMATS[fmt][0])

    # --- tree walk -----------------------------------------------------------------------------------
    def _children(self, subject, node: TreeNode, value: dict, record: str, pointer: str) -> None:
        for child in node.ordered():
            item = value.get(child.key) if isinstance(value, dict) else None
            if item is None:
                continue
            items = item if child.repeat and isinstance(item, list) else [item]
            for index, entry in enumerate(items):
                at = f"{pointer}/{_escape(child.key)}" + (f"/{index}" if child.repeat else "")
                obj = self._object(child, entry, record, at)
                if obj is not None:
                    self._link(subject, child, obj)

    def _link(self, subject, node: TreeNode, obj) -> None:
        prop = URIRef(node.step["property"])
        if node.step.get("inverse"):
            self.graph.add((obj, prop, subject))
        else:
            self.graph.add((subject, prop, obj))

    def _object(self, node: TreeNode, value, record: str, at: str):
        f = node.field
        if node.children or node.section:  # an object value: a typed blank node, or the field's own IRI value
            if not isinstance(value, dict):
                return None
            own = value.get("@value") if f and not node.section else None
            target = self._value(f, own, at) if own is not None else None
            subject = target if isinstance(target, URIRef) else BNode()
            if isinstance(target, Literal):
                self.graph.add((subject, RDF.value, target))
            self._type(subject, node.step.get("class") or (f or {}).get("target_class"))
            self.origins[subject] = Origin(record, at, node)
            self._children(subject, node, value, record, at)
            return subject
        return self._value(f, value, at, node) if f else None

    def _type(self, subject, cls: str | None) -> None:
        if cls:
            self.graph.add((subject, RDF.type, URIRef(cls)))

    # --- values --------------------------------------------------------------------------------------
    def _value(self, f: dict, value, at: str, node: TreeNode | None = None):
        kind = f["value_kind"]
        if kind == "concept":
            return self._concept(f, value, node)
        if kind == "entity":
            return self._reference(f, value)
        if kind == "uri":
            return URIRef(value) if isinstance(value, str) and is_valid_iri(value) else Literal(str(value))
        if kind == "text_or_uri":
            if isinstance(value, str) and is_valid_iri(value):
                return URIRef(value)
            return self._named(None, str(value), CRM.E41_Appellation)
        return _literal(value, f.get("datatype"))

    def _concept(self, f: dict, value, node: TreeNode | None):
        if not isinstance(value, dict):
            return None
        if is_valid_iri(str(value.get("uri", ""))):
            iri = URIRef(value["uri"])
            for lang, text in (value.get("label") or {}).items():
                self.graph.add((iri, RDFS.label, Literal(text, lang=lang)))
            return iri
        free = (
            BNode()
        )  # ADR-0021: free text (or a malformed URI) as a typed blank node of the range class, never a dummy URI
        prop = node.step["property"] if node else None
        self._type(free, (node.step.get("class") if node else None) or self.ranges.get(prop))
        text = value.get("text", value.get("uri", ""))
        self.graph.add((free, RDFS.label, Literal(str(text), lang=value.get("lang") or None)))
        return free

    def _reference(self, f: dict, value):
        if not isinstance(value, dict):
            return None
        target = f.get("target_class")
        iri = self.namespace + str(value["ref"]) if "ref" in value else str(value.get("uri", ""))
        if "identifier" in value or not is_valid_iri(
            iri
        ):  # a local identifier only (WP-024, Q40), or a malformed ref/URI
            text = value.get("identifier", value.get("ref", value.get("uri", "")))
            return self._named(target, str(text), CRM.E42_Identifier)
        node = URIRef(iri)
        self._type(
            node, target
        )  # the record states what the referenced thing is (needed by sh:class / qualified shapes)
        return node

    def _named(self, cls: str | None, text: str, appellation) -> BNode:
        """`[ a cls ; crm:P1_is_identified_by [ a <appellation> ; crm:P190_has_symbolic_content "text" ] ]`."""
        thing, name = BNode(), BNode()
        self._type(thing, cls)
        self.graph.add((thing, CRM.P1_is_identified_by, name))
        self.graph.add((name, RDF.type, appellation))
        self.graph.add((name, CRM.P190_has_symbolic_content, Literal(text)))
        return thing


def _escape(key: str) -> str:
    return key.replace("~", "~0").replace("/", "~1")


def _literal(value, datatype: str | None) -> Literal:
    """Typed literals only when the value fits the datatype, else plain text: dirty legacy data stays exportable."""
    if isinstance(value, bool):
        return Literal(value)
    if datatype == XSD_NS + "date" and isinstance(value, str) and ISO_DATE.fullmatch(value):
        try:
            date.fromisoformat(value)
            return Literal(value, datatype=XSD.date)
        except ValueError:
            return Literal(value)
    if isinstance(value, (int, float)) and datatype == XSD_NS + "decimal":
        return Literal(Decimal(str(value)), datatype=XSD.decimal)  # an int kept as int would be an ill-typed decimal
    if isinstance(value, (int, float)):
        return Literal(value, datatype=XSD.integer if datatype == XSD_NS + "integer" else None)
    return Literal(str(value))
