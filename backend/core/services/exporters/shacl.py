"""Profile → SHACL profile file (WP-017, ADR-0010, ADR-0019) in the format of docs/import-formats.md § SHACL profile.

One root node shape per class form (`cfy:rootShape`, named by its class; `cfy:defaultShape` for the default).
A relation to a class with its own class form points `sh:node` to that root shape and names its mode (`cfy:nesting`); linked lists
are property shapes of the parent too (WP-142). Inverse of `ShaclProfileMapper`: importing the written file yields the same class
forms (round trip).
"""

from dataclasses import dataclass
from urllib.parse import quote

from rdflib import RDF, RDFS, BNode, Graph, Literal, URIRef
from rdflib.collection import Collection
from rdflib.namespace import DCTERMS, OWL, SH, XSD

from core.models import Profile, Project, Release
from core.schemas.profiles import DEFAULT_WIDGET, IRI_OPTIONS, LITERAL_KINDS, field_options
from core.services.exporters.output import RdfOutput
from core.services.identifiers import UriBuilder, is_absolute_uri
from core.services.importers.shacl_fields import CFY, DASH, EDITORS
from core.services.profile_tree import ProfileTree, TreeNode, local_name

WIDGET_EDITORS = {widget: editor for editor, widget in EDITORS.items()}
OBLIGATION = {name: CFY[name] for name in ("mandatory", "conditional", "recommended", "optional")}
SEVERITY = {"mandatory": SH.Violation, "recommended": SH.Warning}


def _literals(graph: Graph, subject, predicate, lang_map: dict | None) -> None:
    for lang, text in (lang_map or {}).items():
        graph.add((subject, predicate, Literal(text) if lang == "und" else Literal(text, lang=lang)))


@dataclass
class ProfileSource:
    """What the writer needs: the live profile, or the snapshot of one of its releases (record validation, WP-025)."""

    project: Project
    class_forms: list[dict]
    default_class: str | None
    ontology_project: Project
    version: str | None  # None: the latest release of the project (live profile)

    @classmethod
    def of(cls, profile: Profile) -> "ProfileSource":
        return cls(profile.project, profile.class_forms, profile.default_class, profile.ontology_release.project, None)

    @classmethod
    def of_release(cls, release: Release) -> "ProfileSource":
        content = release.snapshot["profile"]
        ontology = Project.objects.get(slug=content["ontology"]["project"])
        return cls(release.project, content["class_forms"], content["default_class"], ontology, release.version)

    def ordered_forms(self) -> list[dict]:
        """The default class form first (stable shape names across exports)."""
        return sorted(self.class_forms, key=lambda form: form["class"] != self.default_class)


class ShaclProfileWriter:
    def __init__(self, profile: Profile | ProfileSource):
        self.profile = profile if isinstance(profile, ProfileSource) else ProfileSource.of(profile)
        self.project = self.profile.project
        uris = UriBuilder()
        self.iri = URIRef(uris.project_uri(self.project))
        self.namespace = str(self.iri).rstrip("/#") + "/"
        self.ontology = URIRef(uris.project_uri(self.profile.ontology_project))
        self.output = RdfOutput("sh", "cfy", "dash", "dcterms", "owl", "rdfs", "xsd", shape=self.namespace)
        self.graph = self.output.graph
        self.shape_names: set[str] = set()
        self.roots: dict[str, URIRef] = {}  # class → root shape of its class form

    def write(self, fmt: str = "ttl") -> str:
        self._header()
        forms = self.profile.ordered_forms()
        self.roots = {
            form["class"]: self._shape_iri(form["class"]) for form in forms
        }  # named first: relations point here
        self.graph.add((self.iri, CFY.defaultShape, self.roots[forms[0]["class"]]))
        for form in forms:
            root, tree = self.roots[form["class"]], ProfileTree(form["fields"])
            self.graph.add((self.iri, CFY.rootShape, root))
            self._groups(form["groups"])
            self._node_shape(root, form["class"], None, tree.root)
            self._properties(root, tree.list_root)
        return self.output.serialize(fmt)

    # --- header and groups --------------------------------------------------------------------
    def _header(self) -> None:
        g, p = self.graph, self.iri
        g.add((p, RDF.type, CFY.Profile))
        _literals(g, p, DCTERMS.title, self.project.title)
        _literals(g, p, DCTERMS.description, self.project.description)
        if self.project.license:
            g.add((p, DCTERMS.license, URIRef(self.project.license)))
        version = self.profile.version
        if version is None:
            latest = Release.objects.filter(project=self.project).order_by("created_at", "pk").last()
            version = latest.version if latest else "1"
        g.add((p, OWL.versionInfo, Literal(version)))
        g.add((p, CFY.ontology, self.ontology))

    def _group_iri(self, group_id: str) -> URIRef:
        return URIRef(group_id if is_absolute_uri(group_id) else self.namespace + "group-" + quote(group_id, safe=""))

    def _groups(self, groups: list[dict]) -> None:
        for group in groups:
            iri = self._group_iri(group["id"])
            self.graph.add((iri, RDF.type, SH.PropertyGroup))
            _literals(self.graph, iri, RDFS.label, group.get("label"))
            self.graph.add((iri, SH.order, Literal(group.get("order", 0))))

    # --- shapes --------------------------------------------------------------------------------
    def _shape_iri(self, cls: str) -> URIRef:
        name, n = local_name(cls) + "Shape", 1
        while name in self.shape_names:  # the same class as section in several places: one shape each
            n += 1
            name = f"{local_name(cls)}Shape{n}"
        self.shape_names.add(name)
        return URIRef(self.namespace + name)

    def _node_shape(self, iri: URIRef, cls: str, field: dict | None, node: TreeNode) -> None:
        self.graph.add((iri, RDF.type, SH.NodeShape))
        self.graph.add((iri, SH.targetClass, URIRef(cls)))
        if field:
            _literals(self.graph, iri, SH.name, field.get("label"))
        self._properties(iri, node)

    def _properties(self, parent, node: TreeNode) -> None:
        for child in node.ordered():
            ps = BNode()
            self.graph.add((parent, SH.property, ps))
            self.graph.add((ps, SH.path, self._path(child)))
            value = self._counts(ps, child)
            if child.step.get("class"):
                self.graph.add((value, SH["class"], URIRef(child.step["class"])))
            if child.field:
                self._field(ps, value, child)
                self._value_shapes(parent, child)
            if child.children and not child.section:
                inner = BNode()
                self.graph.add((value, SH.node, inner))
                self._properties(inner, child)

    def _path(self, node: TreeNode):
        prop = URIRef(node.step["property"])
        if not node.step.get("inverse"):
            return prop
        path = BNode()
        self.graph.add((path, SH.inversePath, prop))
        return path

    def _counts(self, ps, node: TreeNode):
        """Cardinality of the step with the severity of its obligation (ADR-0010); qualified steps put their class into
        sh:qualifiedValueShape. Returns where the step class and the structure (sections, inner steps) go."""
        g, minimum, single = self.graph, 1 if node.requirement else 0, not node.repeat
        if minimum:
            g.add((ps, SH.severity, SEVERITY[node.requirement]))
        if not node.qualified:
            if minimum:
                g.add((ps, SH.minCount, Literal(1)))
            if single:
                g.add((ps, SH.maxCount, Literal(1)))
            return ps
        value = BNode()
        g.add((ps, SH.qualifiedValueShape, value))
        if minimum or not single:
            g.add((ps, SH.qualifiedMinCount, Literal(minimum)))
        if single:
            g.add((ps, SH.qualifiedMaxCount, Literal(1)))
        return value

    def _field(self, ps, value, node: TreeNode) -> None:
        g, f = self.graph, node.field
        _literals(g, ps, SH.name, f.get("label"))
        _literals(g, ps, SH.description, f.get("description"))
        g.add((ps, CFY.obligation, OBLIGATION[f["obligation"]]))
        g.add((ps, SH.order, Literal(f.get("order", 0))))
        if f.get("group"):
            g.add((ps, SH.group, self._group_iri(f["group"])))
        if f["widget"] != DEFAULT_WIDGET[f["value_kind"]]:
            g.add((ps, DASH.editor, WIDGET_EDITORS[f["widget"]]))
        for binding in f.get("bindings", []):
            b = BNode()
            g.add((ps, CFY.binding, b))
            g.add((b, CFY.scheme, URIRef(binding["scheme"])))
            for root in binding.get("roots", []):
                g.add((b, CFY.root, URIRef(root)))
            g.add((b, CFY.select, CFY[binding.get("select", "any")]))
            g.add((b, CFY.allowManual, Literal(bool(binding.get("allow_manual", True)))))
        if f["value_kind"] == "entity":
            self._entity(ps, value, node)

    def _value_shapes(self, parent, node: TreeNode) -> None:
        """Value constraints in their own property shape on the same path (WP-213): a wrong kind of value or one outside the
        form's rules is a Violation whatever the obligation, a term field's are a Warning (free text, another vocabulary,
        ADR-0021). A field with inner steps holds its own literal value in `rdf:value` (Q167), required by its obligation; a URI
        or term field with inner steps is its own address (Q172 b), see `_address_shapes`."""
        f, kind = node.field, node.field["value_kind"]
        own = bool(node.children) and kind in LITERAL_KINDS
        constraints = []
        if kind in LITERAL_KINDS and f.get("datatype"):
            constraints.append((SH.datatype, URIRef(f["datatype"])))
        elif kind in ("uri", "concept"):
            if not node.children:
                constraints.append((SH.nodeKind, SH.IRI))
            if f.get("target_class") and not node.step.get("class"):  # the term class of a term field (WP-158)
                constraints.append((SH["class"], URIRef(f["target_class"])))
        elif kind == "text_or_uri":
            constraints.append((SH.nodeKind, SH.BlankNodeOrIRI))
        if f.get("options"):
            constraints.append((SH["in"], self._options(f)))
        self._value_shape(parent, node, constraints, SH.Warning if kind == "concept" else SH.Violation, own)
        if own and node.requirement:
            self._value_shape(parent, node, [(SH.minCount, Literal(1))], SEVERITY[node.requirement], own)
        if node.children and kind in ("uri", "concept"):
            self._address_shapes(parent, node)

    def _value_shape(self, parent, node: TreeNode, constraints: list, severity, own: bool) -> None:
        """`[ sh:path P ; sh:severity S ; constraints ]`. A qualified step counts the values of its class that break them
        (`sh:qualifiedValueShape [ sh:class C ; sh:not [ … ] ] ; sh:qualifiedMaxCount 0`): siblings on P are not its values."""
        if not constraints:
            return
        g, vs = self.graph, BNode()
        g.add((parent, SH.property, vs))
        g.add((vs, SH.path, self._path(node)))
        g.add((vs, SH.severity, severity))
        target = vs
        if node.qualified:
            qualified, target = BNode(), BNode()
            g.add((vs, SH.qualifiedValueShape, qualified))
            g.add((vs, SH.qualifiedMaxCount, Literal(0)))
            g.add((qualified, SH["class"], URIRef(node.step["class"])))
            g.add((qualified, SH["not"], target))
        if own:
            inner, target = target, BNode()
            g.add((inner, SH.property, target))
            g.add((target, SH.path, RDF.value))
            if not node.qualified:
                g.add((target, SH.severity, severity))  # results of a nested sh:property keep its own severity
        for predicate, obj in constraints:
            g.add((target, predicate, obj))

    def _address_shapes(self, parent, node: TreeNode) -> None:
        """The record writer makes a URI or term field with inner steps the node of its address; else a blank node that holds
        a value that is no address in `rdf:value`, a term field's free text as `rdfs:label`, or nothing when there is no
        value. So, as the validator: no address in `rdf:value` is a Violation, free text a Warning, no value by obligation."""
        self._value_shape(parent, node, [(SH.nodeKind, SH.IRI)], SH.Violation, True)
        term = node.field["value_kind"] == "concept"
        if node.requirement:
            empty = [(RDF.value, SH.maxCount)] + ([(RDFS.label, SH.maxCount)] if term else [])
            self._blank_shape(parent, node, SEVERITY[node.requirement], empty)
        if term:
            self._blank_shape(parent, node, SH.Warning, [(RDFS.label, SH.minCount)])

    def _blank_shape(self, parent, node: TreeNode, severity, counts: list) -> None:
        """No value of P (of the step class) may be a blank node with these counts (`sh:maxCount 0`: without, `sh:minCount 1`:
        with that property): `sh:qualifiedValueShape [ sh:nodeKind sh:BlankNode ; … ] ; sh:qualifiedMaxCount 0`."""
        g, vs, blank = self.graph, BNode(), BNode()
        g.add((parent, SH.property, vs))
        g.add((vs, SH.path, self._path(node)))
        g.add((vs, SH.severity, severity))
        g.add((vs, SH.qualifiedValueShape, blank))
        g.add((vs, SH.qualifiedMaxCount, Literal(0)))
        if node.qualified:
            g.add((blank, SH["class"], URIRef(node.step["class"])))
        g.add((blank, SH.nodeKind, SH.BlankNode))
        for path, count in counts:
            inner = BNode()
            g.add((blank, SH.property, inner))
            g.add((inner, SH.path, path))
            g.add((inner, count, Literal(0 if count == SH.maxCount else 1)))

    def _options(self, f: dict) -> BNode:
        """`sh:in` (WP-069): IRI options with `rdfs:label` in the shapes graph, literal options typed like the field."""
        g, members = self.graph, []
        for option in field_options(f):
            if f["value_kind"] in IRI_OPTIONS:
                members.append(URIRef(option["value"]))
                _literals(g, members[-1], RDFS.label, option["label"])
            else:
                datatype = f.get("datatype")
                members.append(
                    Literal(
                        option["value"], datatype=URIRef(datatype) if datatype and datatype != str(XSD.string) else None
                    )
                )
        head = BNode()
        Collection(g, head, members)
        return head

    def _entity(self, ps, value, node: TreeNode) -> None:
        g, f = self.graph, node.field
        if not node.step.get("class"):
            g.add((value, SH["class"], URIRef(f["target_class"])))
        if f["nesting"] == "inline":
            shape = self._shape_iri(f["target_class"])
            g.add((value, SH.node, shape))
            self._node_shape(shape, f["target_class"], f, node)
        elif f["target_class"] in self.roots:  # a relation between class forms: never walked into
            g.add((value, SH.node, self.roots[f["target_class"]]))
            g.add((ps, CFY.nesting, CFY[f["nesting"]]))
