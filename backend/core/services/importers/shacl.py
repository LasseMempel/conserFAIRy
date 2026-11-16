"""SHACL profile file → profile header, one class form and an import report (WP-016, docs/import-formats.md § SHACL profile).

The walk starts at `cfy:rootShape` (one per file; several: WP-142). Named node shapes reached through `sh:node` are inline sections (safety cap, cycle guard: ADR-0022);
property shapes without `sh:name` are intermediate steps; qualified steps use `sh:qualifiedValueShape`. Strict on structure (Q27); constructs
outside the subset are reported with their location and skipped.
"""

from collections import Counter

from rdflib import RDF, RDFS, BNode, Literal, URIRef
from rdflib.namespace import OWL, SH

from core.schemas.profiles import MAX_FIELDS, MAX_STEPS, PROFILE, ProfileHeader
from core.schemas.registry import compact
from core.services.errors import ErrorItem, Invalid
from core.services.importers.mapping import MAX_LISTED, MappedImport, RdfMapper
from core.services.importers.shacl_fields import CFY, ShaclFields

# Work budget of the walk: shared sections are copied per use, so a small file could otherwise expand exponentially.
MAX_VISITS = 5 * MAX_FIELDS
HANDLED_HEADER = {RDF.type, OWL.versionInfo, CFY.ontology, CFY.rootShape}
UNSUPPORTED = (SH["or"], SH["and"], SH.xone, SH["not"], SH.sparql)


class ShaclProfileMapper(RdfMapper):
    def __init__(self, graph, release: bool = True):
        super().__init__(graph)
        self.release = release
        self.fields: list[dict] = []
        self.unsupported: list[dict] = []
        self.notes: Counter[str] = Counter()
        self.current_shape = None  # named node shape being walked, for report locations
        self.visits = 0
        self.field_builder = ShaclFields(self)

    # --- entry point -------------------------------------------------------------
    def map(self) -> MappedImport:
        profile = self.single_subject(
            CFY.Profile, "cfy:Profile", missing_code="import.profile_missing", several_code="import.profile_several"
        )
        header = self.header(profile, PROFILE, ProfileHeader, HANDLED_HEADER)
        ontology, roots = self.graph.value(profile, CFY.ontology), list(self.graph.objects(profile, CFY.rootShape))
        root = roots[0] if len(roots) == 1 else None
        target_class = self.graph.value(root, SH.targetClass) if isinstance(root, URIRef) else None
        if not isinstance(ontology, URIRef):
            self.fail("shacl.ontology_missing", f"{profile}: cfy:ontology (the owl:Ontology IRI) is required", profile)
        if len(roots) > 1:
            self.fail("shacl.root_several", f"{profile}: only one cfy:rootShape can be imported", profile)
            target_class = None
        elif not isinstance(target_class, URIRef):
            self.fail(
                "shacl.root_missing",
                f"{profile}: cfy:rootShape must be a node shape with sh:targetClass (a class IRI)",
                profile,
            )
            target_class = None
        groups = self._groups()
        if target_class is not None:
            self._walk(root, [], [], 0, {root})
        version = self.version(profile, required=self.release)
        if self.errors:
            raise self.rejected()
        form = {"class": str(target_class), "fields": self.fields, "groups": groups, **self._naming(root)}
        report = self._report(profile, ontology, target_class, groups)
        return MappedImport(
            str(profile),
            header,
            [],
            {},
            version,
            None,
            report,
            extra={"ontology": str(ontology), "class_forms": [form], "default_class": str(target_class)},
        )

    def _naming(self, root) -> dict:
        """`cfy:word` (absent: the service derives it from the class label) and `cfy:identifierField` of the root shape."""
        naming = {}
        for key, predicate in (("word", CFY.word), ("identifier_field", CFY.identifierField)):
            value = self.graph.value(root, predicate)
            if isinstance(value, Literal):
                naming[key] = str(value)
        return naming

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
            self.field_builder.field(ps, value, path, counts, cls, node, depth, stack)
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

    # --- helpers -------------------------------------------------------------------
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

    def _report(self, profile, ontology, target_class, groups) -> dict:
        bindings = [b for f in self.fields for b in f.get("bindings", [])]
        return {
            "profile": str(profile),
            "ontology": str(ontology) if ontology else None,
            "default_class": str(target_class) if target_class else None,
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
