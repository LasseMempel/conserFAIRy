"""Profile → SHACL profile file (WP-017, ADR-0010, ADR-0019) in the format of docs/import-formats.md § SHACL profile.

One root node shape per class form (`cfy:rootShape`, with `cfy:word` and `cfy:identifierField`; `cfy:defaultShape` for the default).
A relation to a class with its own class form points `sh:node` to that root shape and names its mode (`cfy:nesting`); linked lists
are property shapes of the parent too (WP-142). Inverse of `ShaclProfileMapper`: importing the written file yields the same class
forms (round trip).
"""

from dataclasses import dataclass
from urllib.parse import quote

from rdflib import RDF, RDFS, BNode, Graph, Literal, Namespace, URIRef
from rdflib.collection import Collection
from rdflib.namespace import DCTERMS, OWL, SH, XSD

from core.models import Profile, Project, Release
from core.schemas.profiles import DEFAULT_WIDGET, IRI_OPTIONS, field_options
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
        self.graph = Graph()
        self.shape_names: set[str] = set()
        self.roots: dict[str, URIRef] = {}  # class → root shape of its class form
        for prefix, ns in (
            ("sh", SH),
            ("cfy", CFY),
            ("dash", DASH),
            ("dcterms", DCTERMS),
            ("owl", OWL),
            ("rdfs", RDFS),
            ("xsd", XSD),
        ):
            self.graph.bind(prefix, ns)
        self.graph.bind("shape", Namespace(self.namespace))

    def write(self) -> str:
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
            self.graph.add((root, CFY.word, Literal(form["word"])))
            if form.get("identifier_field"):
                self.graph.add((root, CFY.identifierField, Literal(form["identifier_field"])))
        return self.graph.serialize(format="turtle")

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
        g = self.graph
        for child in node.ordered():
            ps = BNode()
            g.add((parent, SH.property, ps))
            prop = URIRef(child.step["property"])
            if child.step.get("inverse"):
                path = BNode()
                g.add((path, SH.inversePath, prop))
                g.add((ps, SH.path, path))
            else:
                g.add((ps, SH.path, prop))
            value = self._counts(ps, child)
            if child.step.get("class"):
                g.add((value, SH["class"], URIRef(child.step["class"])))
            if child.field:
                self._field(ps, value, child)
            if child.children and not child.section:
                inner = BNode()
                g.add((value, SH.node, inner))
                self._properties(inner, child)

    def _counts(self, ps, node: TreeNode):
        """Cardinality of the step (ADR-0010); qualified steps put their value constraints into sh:qualifiedValueShape."""
        g, minimum, single = self.graph, 1 if node.requirement else 0, not node.repeat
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
        if f["obligation"] in SEVERITY:
            g.add((ps, SH.severity, SEVERITY[f["obligation"]]))
        g.add((ps, SH.order, Literal(f.get("order", 0))))
        if f.get("group"):
            g.add((ps, SH.group, self._group_iri(f["group"])))
        if f["widget"] != DEFAULT_WIDGET[f["value_kind"]]:
            g.add((ps, DASH.editor, WIDGET_EDITORS[f["widget"]]))
        if f.get("options"):
            self._options(value, f)
        for binding in f.get("bindings", []):
            b = BNode()
            g.add((ps, CFY.binding, b))
            g.add((b, CFY.scheme, URIRef(binding["scheme"])))
            for root in binding.get("roots", []):
                g.add((b, CFY.root, URIRef(root)))
            g.add((b, CFY.select, CFY[binding.get("select", "any")]))
            g.add((b, CFY.allowManual, Literal(bool(binding.get("allow_manual", True)))))
        self._value_kind(ps, value, node)

    def _options(self, value, f: dict) -> None:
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
        g.add((value, SH["in"], head))

    def _value_kind(self, ps, value, node: TreeNode) -> None:
        g, f, kind = self.graph, node.field, node.field["value_kind"]
        if kind in ("text", "number", "date") and f.get("datatype"):
            g.add((value, SH.datatype, URIRef(f["datatype"])))
        elif kind in ("uri", "concept"):
            g.add((value, SH.nodeKind, SH.IRI))
            if f.get("target_class") and not node.step.get("class"):  # the term class of a term field (WP-158)
                g.add((value, SH["class"], URIRef(f["target_class"])))
        elif kind == "text_or_uri":
            g.add((value, SH.nodeKind, SH.BlankNodeOrIRI))
        elif kind == "entity":
            if not node.step.get("class"):
                g.add((value, SH["class"], URIRef(f["target_class"])))
            if f["nesting"] == "inline":
                shape = self._shape_iri(f["target_class"])
                g.add((value, SH.node, shape))
                self._node_shape(shape, f["target_class"], f, node)
            elif f["target_class"] in self.roots:  # a relation between class forms: never walked into
                g.add((value, SH.node, self.roots[f["target_class"]]))
                g.add((ps, CFY.nesting, CFY[f["nesting"]]))
