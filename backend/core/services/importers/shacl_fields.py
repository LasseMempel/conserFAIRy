"""Field building of the SHACL profile import (split from ShaclProfileMapper in WP-152): obligation, value kind, sections,
bindings and `sh:in` options of one named property shape."""

from rdflib import RDF, Literal, Namespace, URIRef
from rdflib.collection import Collection
from rdflib.namespace import RDFS, SH, XSD

from core.schemas.profiles import DEFAULT_WIDGET, inverse_literal, widget_problem
from core.schemas.registry import compact

CFY = Namespace("https://www.w3id.org/conserfairy/ns/profile#")
DASH = Namespace("http://datashapes.org/dash#")
RDF_LANG = RDF.langString
MAX_SECTION_DEPTH = 10  # ADR-0022
DATATYPE_KIND = {
    XSD.string: "text",
    RDF_LANG: "text",
    XSD.boolean: "text",
    XSD.decimal: "number",
    XSD.integer: "number",
    XSD.date: "date",
    XSD.gYear: "date",
}
EDITORS = {
    DASH.TextAreaEditor: "textarea",
    DASH.DatePickerEditor: "date",
    DASH.EnumSelectEditor: "select",
    DASH.AutoCompleteEditor: "picker",
    DASH.DetailsEditor: "details",
    DASH.BooleanSelectEditor: "checkbox",
}
NESTINGS = {None: "reference", CFY["reference"]: "reference", CFY["list"]: "list"}
OBLIGATIONS = {
    CFY.mandatory: "mandatory",
    CFY.conditional: "conditional",
    CFY.recommended: "recommended",
    CFY.optional: "optional",
}


class ShaclFields:
    """Builds the fields of one ShaclProfileMapper; walks sections and reports problems through the mapper."""

    def __init__(self, mapper):
        self.mapper = mapper

    def field(self, ps, value, path, counts, cls, node, depth: int, stack: set) -> None:
        field = {
            "path": path,
            "label": self.mapper._lang_map(ps, SH.name),
            "order": self.mapper._int(ps, SH.order, len(self.mapper.fields)),
        }
        self.mapper.fields.append(field)  # before the parts of a section, which the walk below adds
        description = self.mapper._lang_map(ps, SH.description)
        if description:
            field["description"] = description
        repeat_at = next((i for i, m in enumerate(counts) if m is None), None)
        if repeat_at is not None:
            field["repeat_at"] = repeat_at
        field["obligation"] = self._obligation(ps, value, path)
        group = self.mapper.graph.value(ps, SH.group)
        if isinstance(group, URIRef):
            field["group"] = str(group)
        field.update(self._value_kind(ps, value, cls, node, path, depth, stack))
        if inverse_literal(path[-1], field["value_kind"]):  # a literal would be the subject of the triple (AUDIT-4)
            self.mapper._unsupported(ps, "inverse path ending in a literal value", path)
            self.mapper.fields.remove(field)
            return
        if (
            (field.get("nesting") in ("reference", "list") or field["value_kind"] == "concept")
            and value == ps
            and "class" in path[-1]
            and path[-1]["class"] == field.get("target_class")
        ):
            del path[-1]["class"]  # the writer states the target (term) class as `sh:class`: no step class
        editor = self.mapper.graph.value(ps, DASH.editor)
        field["widget"] = EDITORS.get(editor, DEFAULT_WIDGET[field["value_kind"]])
        if editor is not None and editor not in EDITORS:
            self.mapper.notes["unknown dash:editor"] += 1
        elif widget_problem(field["value_kind"], field["widget"], field.get("datatype"), bool(field.get("options"))):
            self.mapper.notes["dash:editor does not fit the value kind; default widget used"] += 1
            field["widget"] = DEFAULT_WIDGET[field["value_kind"]]

    def _obligation(self, ps, value, path) -> str:
        stated = OBLIGATIONS.get(self.mapper.graph.value(ps, CFY.obligation))
        minimum = self.mapper._int(ps, SH.qualifiedMinCount, None) or self.mapper._int(ps, SH.minCount, 0)
        if stated is None:
            self.mapper.notes["obligation derived from sh:minCount"] += 1
            return "mandatory" if minimum else "optional"
        if (stated in ("mandatory", "recommended")) != bool(minimum):
            self.mapper.notes["cfy:obligation does not match sh:minCount (ADR-0010)"] += 1
        return stated

    def _value_kind(self, ps, value, cls, node, path, depth: int, stack: set) -> dict:
        datatype, kind = self.mapper.graph.value(value, SH.datatype), self.mapper.graph.value(value, SH.nodeKind)
        options = self._options(value)
        if datatype == RDF_LANG:  # no language maps yet (WP-131): plain text, reported (Q152)
            self.mapper.notes["rdf:langString read as plain text (xsd:string)"] += 1
            datatype = XSD.string
        if datatype is not None:
            if datatype not in DATATYPE_KIND:
                self.mapper._unsupported(ps, f"sh:datatype {compact(str(datatype))}", path)
            literals = [o for o in options if not o.pop("iri")]
            return {
                "value_kind": DATATYPE_KIND.get(datatype, "text"),
                "datatype": str(datatype),
                **({"options": literals} if literals else {}),
            }
        if node in self.mapper.roots:  # a relation to another class form (or its own)
            return self._relation(ps, cls if isinstance(cls, URIRef) else self.mapper.roots[node])
        if isinstance(node, URIRef) and isinstance(cls, URIRef):  # a section: named node shape, inline
            return self._section(ps, node, cls, path, depth, stack)
        options = [o for o in options if o.pop("iri")]
        bindings = [self._binding(b) for b in self.mapper.graph.objects(ps, CFY.binding)]
        if bindings:
            return {
                "value_kind": "concept",
                "bindings": [b for b in bindings if b],
                **({"target_class": str(cls)} if isinstance(cls, URIRef) else {}),  # the term class (WP-158 D1)
                **({"options": options} if options else {}),
            }
        if kind in (SH.BlankNodeOrIRI, SH.IRIOrLiteral):
            return {"value_kind": "text_or_uri"}
        if kind == SH.IRI or options:  # a class here only qualifies the step
            return {"value_kind": "uri", **({"options": options} if options else {})}
        if isinstance(cls, URIRef) and node is None:
            return {"value_kind": "entity", "nesting": "reference", "target_class": str(cls)}
        if isinstance(cls, URIRef):  # class + blank inner shape: a structured part
            return {"value_kind": "entity", "nesting": "inline", "target_class": str(cls)}
        self.mapper.notes["no value kind given; text assumed"] += 1
        return {"value_kind": "text"}

    def _relation(self, ps, cls) -> dict:
        """`cfy:nesting cfy:list` → linked list, `cfy:reference` or absent → pick existing (WP-142 D2)."""
        mode = self.mapper.graph.value(ps, CFY.nesting)
        if mode not in NESTINGS:
            self.mapper.notes["unknown cfy:nesting; pick existing assumed"] += 1
        return {"value_kind": "entity", "nesting": NESTINGS.get(mode, "reference"), "target_class": str(cls)}

    def _section(self, ps, node, cls, path, depth: int, stack: set) -> dict:
        if node in stack or depth + 1 > MAX_SECTION_DEPTH:
            reason = "cycle" if node in stack else f"deeper than {MAX_SECTION_DEPTH} sections"
            self.mapper._unsupported(ps, f"section {compact(str(node))}: {reason}; imported as a reference", path)
            return {"value_kind": "entity", "nesting": "reference", "target_class": str(cls)}
        outer = self.mapper.current_shape
        # the section's own steps never repeat for its parts; their repeat_at indexes the full path
        self.mapper._walk(node, path, [1] * len(path), depth + 1, stack | {node})
        self.mapper.current_shape = outer
        return {"value_kind": "entity", "nesting": "inline", "target_class": str(cls)}

    def _binding(self, node) -> dict | None:
        scheme = self.mapper.graph.value(node, CFY.scheme)
        if not isinstance(scheme, URIRef):
            self.mapper.fail("shacl.binding_without_scheme", f"cfy:binding without cfy:scheme near {node}")
            return None
        allow = self.mapper.graph.value(node, CFY.allowManual)
        return {
            "scheme": str(scheme),
            "roots": sorted(str(r) for r in self.mapper.graph.objects(node, CFY.root) if isinstance(r, URIRef)),
            "select": "leaf" if self.mapper.graph.value(node, CFY.select) == CFY.leaf else "any",
            "allow_manual": True if allow is None else str(allow).lower() in ("true", "1"),
        }

    def _options(self, value) -> list[dict]:
        """`sh:in` members (WP-069): IRIs with their `rdfs:label`s from the shapes graph, literals as their own label."""
        head = self.mapper.graph.value(value, SH["in"])
        try:
            members = list(Collection(self.mapper.graph, head)) if head is not None else []
        except ValueError:  # rdflib refuses an `rdf:rest` cycle
            self.mapper.fail(
                "shacl.list_loop",
                f"{self.mapper._location(value, [])}: the sh:in list is not a valid RDF list (rdf:rest loops back)",
            )
            return []
        return [
            {
                "value": str(item),
                "label": self.mapper._lang_map(item, RDFS.label) if isinstance(item, URIRef) else {},
                "iri": isinstance(item, URIRef),
            }
            for item in members
            if isinstance(item, URIRef | Literal)
        ]
