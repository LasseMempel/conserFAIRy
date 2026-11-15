"""SHACL profile file → profile header, fields, groups and an import report (WP-016, docs/import-formats.md § SHACL profile).

The walk starts at `cfy:rootShape`. Named node shapes reached through `sh:node` are inline sections (safety cap, cycle guard: ADR-0022);
property shapes without `sh:name` are intermediate steps; qualified steps use `sh:qualifiedValueShape`. Strict on structure (Q27); constructs
outside the subset are reported with their location and skipped.
"""

from collections import Counter

from rdflib import RDF, RDFS, BNode, Literal, Namespace, URIRef
from rdflib.collection import Collection
from rdflib.namespace import OWL, SH, XSD

from core.schemas.profiles import DEFAULT_WIDGET, MAX_FIELDS, MAX_STEPS, PROFILE, ProfileHeader, widget_problem
from core.schemas.registry import compact
from core.services.errors import ErrorItem, Invalid
from core.services.importers.mapping import MAX_LISTED, MappedImport, RdfMapper

CFY = Namespace("https://www.w3id.org/conserfairy/ns/profile#")
DASH = Namespace("http://datashapes.org/dash#")
RDF_LANG = RDF.langString
MAX_SECTION_DEPTH = 10  # ADR-0022
# Work budget of the walk: shared sections are copied per use, so a small file could otherwise expand exponentially.
MAX_VISITS = 5 * MAX_FIELDS
HANDLED_HEADER = {RDF.type, OWL.versionInfo, CFY.ontology, CFY.rootShape}
UNSUPPORTED = (SH["or"], SH["and"], SH.xone, SH["not"], SH.sparql)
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
OBLIGATIONS = {
    CFY.mandatory: "mandatory",
    CFY.conditional: "conditional",
    CFY.recommended: "recommended",
    CFY.optional: "optional",
}


class ShaclProfileMapper(RdfMapper):
    def __init__(self, graph, release: bool = True):
        super().__init__(graph)
        self.release = release
        self.fields: list[dict] = []
        self.unsupported: list[dict] = []
        self.notes: Counter[str] = Counter()
        self.current_shape = None  # named node shape being walked, for report locations
        self.visits = 0

    # --- entry point -------------------------------------------------------------
    def map(self) -> MappedImport:
        profile = self.single_subject(
            CFY.Profile, "cfy:Profile", missing_code="import.profile_missing", several_code="import.profile_several"
        )
        header = self.header(profile, PROFILE, ProfileHeader, HANDLED_HEADER)
        ontology, root = self.graph.value(profile, CFY.ontology), self.graph.value(profile, CFY.rootShape)
        root_class = self.graph.value(root, SH.targetClass) if isinstance(root, URIRef) else None
        if not isinstance(ontology, URIRef):
            self.fail("shacl.ontology_missing", f"{profile}: cfy:ontology (the owl:Ontology IRI) is required", profile)
        if not isinstance(root_class, URIRef):
            self.fail(
                "shacl.root_missing",
                f"{profile}: cfy:rootShape must be a node shape with sh:targetClass (a class IRI)",
                profile,
            )
            root_class = None
        groups = self._groups()
        if root_class is not None:
            self._walk(root, [], [], 0, {root})
        version = self.version(profile, required=self.release)
        if self.errors:
            raise self.rejected()
        content = {"fields": self.fields, "groups": groups}
        report = self._report(profile, ontology, root_class, groups)
        return MappedImport(
            str(profile),
            header,
            [],
            {},
            version,
            None,
            report,
            extra={"ontology": str(ontology), "root_class": str(root_class), **content},
        )

    def _groups(self) -> list[dict]:
        groups = []
        for group in sorted(set(self.graph.subjects(RDF.type, SH.PropertyGroup)), key=str):
            labels = self._lang_map(group, RDFS.label)
            groups.append({"id": str(group), "label": labels, "order": self._int(group, SH.order, 0)})
        return sorted(groups, key=lambda g: (g["order"], g["id"]))

    # --- walk ----------------------------------------------------------------------
    def _walk(self, shape, prefix: list[dict], counts: list, depth: int, stack: set) -> None:
        if len(prefix) >= MAX_STEPS:  # also ends cycles through blank-node shapes, which the section guard does not see
            raise Invalid(
                "Import rejected.",
                [
                    ErrorItem(
                        f"{self._location(shape, prefix)}: a path is longer than {MAX_STEPS} steps",
                        "shacl.path_too_long",
                        {"max": MAX_STEPS},
                    )
                ],
                code="import.rejected",
            )
        if isinstance(shape, URIRef):
            self.current_shape = shape
        for construct in UNSUPPORTED:
            if (shape, construct, None) in self.graph:
                self._unsupported(shape, compact(str(construct)), prefix)
        shapes = sorted(self.graph.objects(shape, SH.property), key=lambda ps: (self._int(ps, SH.order, 0), str(ps)))
        for ps in shapes:
            self._property_shape(ps, prefix, counts, depth, stack)

    def _property_shape(self, ps, prefix: list[dict], counts: list, depth: int, stack: set) -> None:
        self.visits += 1
        if self.visits > MAX_VISITS:
            raise Invalid(
                "Import rejected.",
                [
                    ErrorItem(
                        f"The shapes expand to more than {MAX_VISITS} property shapes "
                        "(a section is copied for every field that uses it).",
                        "shacl.too_many_shapes",
                        {"max": MAX_VISITS},
                    )
                ],
                code="import.rejected",
            )
        step = self._step(ps, prefix)
        if step is None:
            return
        qualified = self.graph.value(ps, SH.qualifiedValueShape)
        value = qualified if qualified is not None else ps
        for construct in UNSUPPORTED:
            if (value, construct, None) in self.graph or (ps, construct, None) in self.graph:
                self._unsupported(ps, compact(str(construct)), prefix + [step])
        cls, node = self.graph.value(value, SH["class"]), self.graph.value(value, SH.node)
        if isinstance(cls, URIRef):
            step["class"] = str(cls)
        path = prefix + [step]
        maximum = self._int(ps, SH.qualifiedMaxCount if qualified is not None else SH.maxCount, None)
        counts = counts + [maximum]
        named = (ps, SH.name, None) in self.graph
        if named:
            self._field(ps, value, path, counts, cls, node, depth, stack)
        elif not isinstance(node, BNode):
            self._unsupported(ps, "property shape without sh:name and without inner steps", path)
            return
        if isinstance(node, BNode):  # inner steps (intermediate step, or parts of a field)
            self._walk(node, path, counts, depth, stack)

    def _step(self, ps, prefix: list[dict]) -> dict | None:
        path = self.graph.value(ps, SH.path)
        if isinstance(path, URIRef):
            return {"property": str(path)}
        inverse = self.graph.value(path, SH.inversePath) if isinstance(path, BNode) else None
        if isinstance(inverse, URIRef):
            return {"property": str(inverse), "inverse": True}
        self._unsupported(ps, "sequence or complex path" if path is not None else "missing sh:path", prefix)
        return None

    def _field(self, ps, value, path, counts, cls, node, depth: int, stack: set) -> None:
        field = {"path": path, "label": self._lang_map(ps, SH.name), "order": self._int(ps, SH.order, len(self.fields))}
        self.fields.append(field)  # before the parts of a section, which the walk below adds
        description = self._lang_map(ps, SH.description)
        if description:
            field["description"] = description
        repeat_at = next((i for i, m in enumerate(counts) if m is None), None)
        if repeat_at is not None:
            field["repeat_at"] = repeat_at
        field["obligation"] = self._obligation(ps, value, path)
        group = self.graph.value(ps, SH.group)
        if isinstance(group, URIRef):
            field["group"] = str(group)
        field.update(self._value_kind(ps, value, cls, node, path, depth, stack))
        editor = self.graph.value(ps, DASH.editor)
        field["widget"] = EDITORS.get(editor, DEFAULT_WIDGET[field["value_kind"]])
        if editor is not None and editor not in EDITORS:
            self.notes["unknown dash:editor"] += 1
        elif widget_problem(field["value_kind"], field["widget"], field.get("datatype"), bool(field.get("options"))):
            self.notes["dash:editor does not fit the value kind; default widget used"] += 1
            field["widget"] = DEFAULT_WIDGET[field["value_kind"]]

    def _obligation(self, ps, value, path) -> str:
        stated = OBLIGATIONS.get(self.graph.value(ps, CFY.obligation))
        minimum = self._int(ps, SH.qualifiedMinCount, None) or self._int(ps, SH.minCount, 0)
        if stated is None:
            self.notes["obligation derived from sh:minCount"] += 1
            return "mandatory" if minimum else "optional"
        if (stated in ("mandatory", "recommended")) != bool(minimum):
            self.notes["cfy:obligation does not match sh:minCount (ADR-0010)"] += 1
        return stated

    def _value_kind(self, ps, value, cls, node, path, depth: int, stack: set) -> dict:
        datatype, kind = self.graph.value(value, SH.datatype), self.graph.value(value, SH.nodeKind)
        options = self._options(value)
        if datatype is not None:
            if datatype not in DATATYPE_KIND:
                self._unsupported(ps, f"sh:datatype {compact(str(datatype))}", path)
            literals = [o for o in options if not o.pop("iri")]
            return {
                "value_kind": DATATYPE_KIND.get(datatype, "text"),
                "datatype": str(datatype),
                **({"options": literals} if literals else {}),
            }
        if isinstance(node, URIRef) and isinstance(cls, URIRef):  # a section: named node shape, inline
            return self._section(ps, node, cls, path, depth, stack)
        options = [o for o in options if o.pop("iri")]
        bindings = [self._binding(b) for b in self.graph.objects(ps, CFY.binding)]
        if bindings:
            return {
                "value_kind": "concept",
                "bindings": [b for b in bindings if b],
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
        self.notes["no value kind given; text assumed"] += 1
        return {"value_kind": "text"}

    def _section(self, ps, node, cls, path, depth: int, stack: set) -> dict:
        if node in stack or depth + 1 > MAX_SECTION_DEPTH:
            reason = "cycle" if node in stack else f"deeper than {MAX_SECTION_DEPTH} sections"
            self._unsupported(ps, f"section {compact(str(node))}: {reason}; imported as a reference", path)
            return {"value_kind": "entity", "nesting": "reference", "target_class": str(cls)}
        outer = self.current_shape
        # the section's own steps never repeat for its parts; their repeat_at indexes the full path
        self._walk(node, path, [1] * len(path), depth + 1, stack | {node})
        self.current_shape = outer
        return {"value_kind": "entity", "nesting": "inline", "target_class": str(cls)}

    def _binding(self, node) -> dict | None:
        scheme = self.graph.value(node, CFY.scheme)
        if not isinstance(scheme, URIRef):
            self.fail("shacl.binding_without_scheme", f"cfy:binding without cfy:scheme near {node}")
            return None
        allow = self.graph.value(node, CFY.allowManual)
        return {
            "scheme": str(scheme),
            "roots": sorted(str(r) for r in self.graph.objects(node, CFY.root) if isinstance(r, URIRef)),
            "select": "leaf" if self.graph.value(node, CFY.select) == CFY.leaf else "any",
            "allow_manual": True if allow is None else str(allow).lower() in ("true", "1"),
        }

    # --- helpers -------------------------------------------------------------------
    def _options(self, value) -> list[dict]:
        """`sh:in` members (WP-069): IRIs with their `rdfs:label`s from the shapes graph, literals as their own label."""
        head = self.graph.value(value, SH["in"])
        try:
            members = list(Collection(self.graph, head)) if head is not None else []
        except ValueError:  # rdflib refuses an `rdf:rest` cycle
            self.fail(
                "shacl.list_loop",
                f"{self._location(value, [])}: the sh:in list is not a valid RDF list (rdf:rest loops back)",
            )
            return []
        return [
            {
                "value": str(item),
                "label": self._lang_map(item, RDFS.label) if isinstance(item, URIRef) else {},
                "iri": isinstance(item, URIRef),
            }
            for item in members
            if isinstance(item, URIRef | Literal)
        ]

    def _lang_map(self, subject, predicate) -> dict:
        result = {}
        for literal in self.graph.objects(subject, predicate):
            if isinstance(literal, Literal):
                lang = literal.language.lower() if literal.language else "und"
                if lang in result and result[lang] != str(literal):
                    self.language_twice(subject, compact(str(predicate)), lang)
                result.setdefault(lang, str(literal))
        return result

    def _int(self, subject, predicate, default):
        value = self.graph.value(subject, predicate)
        try:
            return int(value) if value is not None else default
        except (TypeError, ValueError):
            self.fail(
                "shacl.not_integer",
                f"{subject} {compact(str(predicate))}: {str(value)[:30]!r} is not an integer",
                subject,
                value=str(value)[:30],
            )
            return default

    def _unsupported(self, shape, construct: str, path: list[dict]) -> None:
        self.unsupported.append({"construct": construct, "location": self._location(shape, path)})

    def _location(self, shape, path: list[dict]) -> str:
        steps = " / ".join(("^" if s.get("inverse") else "") + compact(s["property"]) for s in path)
        return steps or compact(str(self.current_shape if isinstance(shape, BNode) else shape))

    def _report(self, profile, ontology, root_class, groups) -> dict:
        bindings = [b for f in self.fields for b in f.get("bindings", [])]
        return {
            "profile": str(profile),
            "ontology": str(ontology) if ontology else None,
            "root_class": str(root_class) if root_class else None,
            "fields": len(self.fields),
            "sections": sum(1 for f in self.fields if f.get("nesting") == "inline"),
            "groups": len(groups),
            "bindings": len(bindings),
            "version": str(self.graph.value(profile, OWL.versionInfo) or "1"),
            "unsupported": self.unsupported[:MAX_LISTED],
            "notes": dict(self.notes),
            "license": self.license_report(profile, "profile"),
            **self.common_report(),
        }
