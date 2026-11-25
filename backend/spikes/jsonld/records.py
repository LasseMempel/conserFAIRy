"""WP-214 task 1 (spike, D2: removed by the first follow-up package or when Q168 is decided "no").

Fixed-form JSON-LD for records: one context per class form, generated from the same `ProfileTree` that defines today's record
keys, and a converter from today's record JSON to the strict variant of D4:
- every key of today stays (terms = record keys, property-scoped contexts per nesting level, `@reverse` for inverse steps);
- IRIs are `{"uri": …}` / `{"ref": …}` objects (both aliases of `@id`, `ref` resolved against `@base` = project namespace);
- step and target classes are written as `"type"` (alias of `@type`): JSON-LD cannot add a triple the data does not hold;
- a value with parts is a node with `"value"` (rdf:value) instead of `"@value"` (a JSON-LD keyword, Q167);
- free text is a node with a language-mapped `label`; a local identifier or a name in a text-or-URI field is the CRM node;
- app-only data (`unverified`, stored names of references) goes under `_app`, a key outside the context (dropped on expansion).
"""

from rdflib import RDF, RDFS

from core.services.exporters.output import CRM
from core.services.identifiers import is_valid_iri
from core.services.profile_tree import ProfileTree, TreeNode
from core.services.profile_schema import LINK_KEYS
from core.services.record_values import XSD_STRING, is_empty

APP = "_app"
IRI_KINDS = ("concept", "entity", "uri", "text_or_uri")
BASE_TERMS = {
    "uri": "@id",
    "ref": "@id",
    "type": "@type",
    "label": {"@id": str(RDFS.label), "@container": "@language"},
    "crm": str(CRM),
    **{key: {"@id": prop} for key, prop in LINK_KEYS.items()},
}


class RecordContext:
    """The context of one class form: a term per record key, nested levels as property-scoped contexts."""

    def __init__(self, tree: ProfileTree, namespace: str):
        self.tree, self.namespace = tree, namespace

    def build(self) -> dict:
        return {"@version": 1.1, "@base": self.namespace, **BASE_TERMS, **self._terms(self.tree.root)}

    def _terms(self, node: TreeNode) -> dict:
        terms = {}
        for child in node.ordered():
            prop, f = child.step["property"], child.field
            term = {"@reverse": prop} if child.step.get("inverse") else {"@id": prop}
            if child.children or child.section:
                scoped = self._terms(child)
                if f and not child.section and f["value_kind"] not in IRI_KINDS:
                    scoped["value"] = {"@id": str(RDF.value), **_coercion(f)}
                if scoped:
                    term["@context"] = scoped
            elif f and f["value_kind"] not in IRI_KINDS:
                term.update(_coercion(f))
            terms[child.key] = term
        return terms


def _coercion(f: dict) -> dict:
    datatype = f.get("datatype")
    return {"@type": datatype} if datatype and datatype != XSD_STRING else {}


class RecordConverter:
    """Today's record JSON → fixed-form JSON-LD (the walk of `RecordRdfWriter`, so differences are format, not walk)."""

    def __init__(self, tree: ProfileTree, ranges: dict[str, str]):
        self.tree, self.ranges = tree, ranges

    def convert(self, local_id: str, data: dict, type_iri: str) -> dict:
        doc = {"ref": local_id, "type": type_iri, **self._node(self.tree.root, data)}
        fields = {child.key for child in self.tree.root.ordered()}
        for key in LINK_KEYS:
            links = data.get(key) if key not in fields else None
            if isinstance(links, list) and links:
                doc[key] = [self._link(v) for v in links if isinstance(v, dict)]
        return doc

    def _link(self, value: dict) -> dict:
        out = {k: value[k] for k in ("ref", "uri") if k in value}
        if value.get("label"):
            out[APP] = {"label": value["label"]}
        return out

    def _node(self, node: TreeNode, value) -> dict:
        out = {}
        for child in node.ordered():
            item = value.get(child.key) if isinstance(value, dict) else None
            if is_empty(item, child):
                continue
            items = item if child.repeat and isinstance(item, list) else [item]
            converted = [c for c in (self._entry(child, e) for e in items if not is_empty(e, child)) if c is not None]
            if converted:
                out[child.key] = converted if child.repeat else converted[0]
        return out

    def _entry(self, node: TreeNode, value):
        f = node.field
        if node.children or node.section:
            if not isinstance(value, dict):
                return None
            out = _typed(node.step.get("class") or (f or {}).get("target_class"))
            own = value.get("@value") if f and not node.section else None
            if not is_empty(own):
                own_value = self._value(f, own, None)
                out.update(
                    own_value
                    if isinstance(own_value, dict) and ("uri" in own_value or "ref" in own_value)
                    else {"value": own_value}
                )
            out.update(self._node(node, value))
            return out
        return self._value(f, value, node) if f else None

    def _value(self, f: dict, value, node: TreeNode | None):
        kind, cls = f["value_kind"], (node.step.get("class") if node else None)
        if kind == "concept":
            return self._concept(value, node, cls)
        if kind == "entity":
            return self._reference(f, value, cls)
        if kind in ("uri", "text_or_uri") and isinstance(value, str) and is_valid_iri(value):
            return {"uri": value, **_typed(cls)}
        if kind == "text_or_uri":
            return _named(None, str(value), CRM.E41_Appellation)
        return value

    def _concept(self, value, node: TreeNode | None, cls: str | None):
        if not isinstance(value, dict):
            return None
        app = {"unverified": value["unverified"]} if "unverified" in value else {}
        if is_valid_iri(str(value.get("uri", ""))):
            out = {"uri": value["uri"], **_typed(cls)}
            if value.get("label"):
                out["label"] = value["label"]
        else:  # ADR-0021: free text as a typed node of the range class
            prop = node.step["property"] if node else None
            text = str(value.get("text", value.get("uri", "")))
            out = {**_typed(cls or self.ranges.get(prop)), "label": {value.get("lang") or "@none": text}}
        return {**out, APP: app} if app else out

    def _reference(self, f: dict, value, cls: str | None):
        if not isinstance(value, dict):
            return None
        target = cls or f.get("target_class")
        app = {"label": value["label"]} if value.get("label") else {}
        if "identifier" not in value and "ref" in value:
            out = {"ref": str(value["ref"]), **_typed(target)}
        elif "identifier" not in value and is_valid_iri(str(value.get("uri", ""))):
            out = {"uri": value["uri"], **_typed(target)}
        else:
            out = _named(
                target, str(value.get("identifier", value.get("ref", value.get("uri", "")))), CRM.E42_Identifier
            )
        return {**out, APP: app} if app else out


def _typed(cls: str | None) -> dict:
    return {"type": cls} if cls else {}


def _named(cls: str | None, text: str, appellation) -> dict:
    name = {"type": str(appellation), "crm:P190_has_symbolic_content": text}
    return {**_typed(cls), "crm:P1_is_identified_by": name}
