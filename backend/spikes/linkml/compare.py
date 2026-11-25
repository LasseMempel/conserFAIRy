"""WP-215 task 2 (spike): what LinkML generates from the KuR profile against what the app makes today.

- structure: the 26 example records through the generated JSON Schema (`json` mode) and through `ProfileSchemaBuilder`;
- shapes: today's record RDF (`RecordRdfWriter`) through pyshacl with the generated shapes (`rdf` mode) and with today's;
- context: the records in the form the `rdf` schema describes, expanded with the generated context, against today's RDF.
"""

from collections import Counter
from dataclasses import dataclass, field

from jsonschema import Draft202012Validator
from pyshacl import validate
from rdflib import RDF, Graph
from rdflib.compare import graph_diff, to_isomorphic
from rdflib.namespace import SH

from core.services.identifiers import is_valid_iri
from core.services.profile_schema import ProfileSchemaBuilder
from core.services.profile_tree import ProfileTree, TreeNode
from core.services.record_values import is_empty
from spikes.jsonld.compare import RecordFormats, ShaclCheck, expand
from spikes.linkml.generate import Artefacts
from spikes.linkml.schema import ProfileToLinkml


@dataclass
class Tally:
    """Counts of one comparison: `ok` of `total`, and what went wrong, grouped."""

    ok: int = 0
    total: int = 0
    reasons: Counter = field(default_factory=Counter)


class LinkmlProfile:
    """The KuR profile release of the example project, as both LinkML schemas and their artefacts."""

    def __init__(self, formats: RecordFormats, prefixes: dict | None = None):
        self.formats = formats
        self.content = formats.release.snapshot["profile"]
        schema_id = formats.namespace  # any IRI: the schema's own id is never dereferenced
        self.converters = {m: ProfileToLinkml(self.content, schema_id, m, prefixes) for m in ("json", "rdf")}
        self.schemas = {m: c.build() for m, c in self.converters.items()}
        self.artefacts = {m: Artefacts(s) for m, s in self.schemas.items()}
        self.names = self.converters["json"].names

    # --- structure ---------------------------------------------------------------------------------
    def structure(self, preserve_names: bool = True) -> tuple[Tally, Tally]:
        """(generated, today): records that pass the structure schema, and the first error message kinds."""
        top = self.names[self.content["default_class"]]
        generated = self.artefacts["json"].json_schema(top, preserve_names)
        forms = {form["class"]: form for form in self.content["class_forms"]}
        linkml, today = Tally(), Tally()
        for _, data, type_iri in self.formats.rows():
            ours = ProfileSchemaBuilder(forms[type_iri]["fields"]).structure()
            theirs = Artefacts.rooted(generated, self.names[type_iri])
            for tally, schema in ((linkml, theirs), (today, ours)):
                errors = list(Draft202012Validator(schema).iter_errors(data))
                tally.total += 1
                tally.ok += not errors
                tally.reasons.update(_reason(e) for e in errors)
        return linkml, today

    # --- shapes ------------------------------------------------------------------------------------
    def shapes(self, **options) -> tuple[Tally, int]:
        """pyshacl on today's RDF of all example records: results of the generated shapes by constraint component and path,
        and the number of results of today's shapes."""
        writer = self.formats.writer()
        for local_id, data, type_iri in self.formats.rows():
            writer.add(local_id, data, type_iri)
        generated = self.artefacts["rdf"].shacl(**options)
        return _shacl(writer.graph, generated), ShaclCheck(self.formats).run(writer.graph, writer.records)[1]

    # --- context -----------------------------------------------------------------------------------
    def context(self) -> Tally:
        """Records that expand to today's triples; missing and extra triples grouped by predicate."""
        ctx, tally = self.artefacts["rdf"].context(), Tally()
        for local_id, data, type_iri in self.formats.rows():
            today = self.formats.today(local_id, data, type_iri)
            shaped = RdfShaped(self.formats.trees[type_iri], self.formats.namespace).record(data)
            doc = {"id": self.formats.namespace + local_id, "@type": type_iri, **shaped.data}
            theirs = expand(doc, ctx)
            _, only_today, only_linkml = graph_diff(to_isomorphic(today), to_isomorphic(theirs))
            tally.total += 1
            tally.ok += not len(only_today) and not len(only_linkml)
            tally.reasons.update(f"missing {_name(p)}" for _, p, _ in only_today)
            tally.reasons.update(f"extra {_name(p)}" for _, p, _ in only_linkml)
            tally.reasons.update(f"dropped: {r}" for r in shaped.dropped)
        return tally


def _reason(error) -> str:
    return f"{error.validator}: {str(error.message)[:60]}"


def _name(prop) -> str:
    return str(prop).rsplit("/", 1)[-1].rsplit("#", 1)[-1]


def _shacl(data: Graph, shapes: Graph) -> Tally:
    _, report, _ = validate(data, shacl_graph=shapes, inference="none", allow_warnings=True)
    tally = Tally()
    for result in report.subjects(RDF.type, SH.ValidationResult):
        component = _name(report.value(result, SH.sourceConstraintComponent))
        tally.reasons[f"{component} {_name(report.value(result, SH.resultPath) or '')}"] += 1
        tally.total += 1
    return tally


@dataclass
class RdfShaped:
    """Today's record JSON in the form the `rdf` schema describes: references and concepts as IRIs, `@value` as `value`.
    What has no form there is dropped and named (free text, local identifiers, names in text-or-URI fields)."""

    tree: ProfileTree
    namespace: str
    data: dict = field(default_factory=dict)
    dropped: Counter = field(default_factory=Counter)

    def record(self, data: dict) -> "RdfShaped":
        self.data = self._node(self.tree.root, data)
        return self

    def _node(self, node: TreeNode, value) -> dict:
        out = {}
        for child in node.ordered():
            item = value.get(child.key) if isinstance(value, dict) else None
            if is_empty(item, child):
                continue
            items = item if child.repeat and isinstance(item, list) else [item]
            shaped = [s for s in (self._entry(child, e) for e in items) if s is not None]
            if shaped:
                out[child.key] = shaped if child.repeat else shaped[0]
        return out

    def _entry(self, node: TreeNode, value):
        if node.children or node.section:
            if not isinstance(value, dict):
                return None
            out = self._node(node, value)
            own = value.get("@value") if node.field and not node.section else None
            if not is_empty(own):
                out["value"] = self._value(node.field, own)
            return out
        return self._value(node.field, value) if node.field else None

    def _value(self, f: dict, value):
        kind = f["value_kind"]
        if kind in ("concept", "entity") and isinstance(value, dict):
            iri = self.namespace + str(value["ref"]) if "ref" in value else value.get("uri")
            if isinstance(iri, str) and is_valid_iri(iri) and "identifier" not in value:
                return iri
            self.dropped["free text or local identifier (our mapping)"] += 1
            return None
        if kind == "text_or_uri" and not (isinstance(value, str) and is_valid_iri(value)):
            self.dropped["name in a text-or-URI field (our mapping)"] += 1
            return None
        return value


def kur_prefixes(formats: RecordFormats) -> dict:
    return {"kur": next(iter(formats.trees)).rsplit("/", 1)[0] + "/"}
