"""WP-215 task 1 (spike, D1 (a)): a profile release compiled to one LinkML schema, so its generators can be compared with ours.

Walks the same `ProfileTree` that defines today's record keys: a class form is a LinkML class (`class_uri` = its class), every step
is a class-local attribute named by its record key (`slot_uri` = the step property), an intermediate step or inline section is an
in-between class (`class_uri` = the step class or target class). LinkML has one meaning per schema, so there are two modes:
- `json`: the schema describes today's stored JSON (concept and reference values are small inlined classes, `@value` a slot),
  to compare the generated JSON Schema with `ProfileSchemaBuilder`;
- `rdf`: the schema describes today's RDF (references and concepts are IRIs of their class, `rdf:value` for a value with parts),
  to compare the generated SHACL and JSON-LD context with today's shapes and `RecordRdfWriter`.
Every profile construct without a LinkML form is kept as an annotation (`cfy_*`) and counted in `gaps`.
"""

import re
from collections import Counter

from rdflib import RDF, RDFS
from rdflib.namespace import OWL, XSD

from core.services.profile_schema import LINK_KEYS
from core.services.profile_tree import ProfileTree, TreeNode, local_name

# xsd datatype → LinkML built-in type; anything else becomes a custom type `typeof: string` with that `uri`
BUILT_IN = {
    str(XSD.string): "string",
    str(XSD.decimal): "decimal",
    str(XSD.integer): "integer",
    str(XSD.boolean): "boolean",
    str(XSD.date): "date",
    str(XSD.dateTime): "datetime",
    str(XSD.double): "double",
    str(XSD.float): "float",
}
DEFAULT_TYPE = {"text": "string", "number": "decimal", "date": "date", "uri": "uri", "text_or_uri": "string"}
PREFIXES = {
    "linkml": "https://w3id.org/linkml/",
    "xsd": str(XSD),
    "rdf": str(RDF),
    "rdfs": str(RDFS),
    "owl": str(OWL),
    "crm": "http://www.cidoc-crm.org/cidoc-crm/",
    "skos": "http://www.w3.org/2004/02/skos/core#",
}
# json mode: today's value objects (profile_schema DEFS) as inlined classes; oneOf has no LinkML form (all slots optional)
VALUE_CLASSES = {
    "ConceptValue": {"uri": "uri", "label": "Any", "unverified": "boolean", "text": "string", "lang": "string"},
    "ReferenceValue": {"ref": "string", "uri": "uri", "label": "Any", "identifier": "string"},
}


def _obligation(f: dict) -> dict:
    return {"required": True} if f["obligation"] == "mandatory" else {"recommended": f["obligation"] == "recommended"}


def class_name(text: str) -> str:
    return re.sub(r"[^0-9A-Za-z]+", "_", text).strip("_")


class ProfileToLinkml:
    def __init__(self, content: dict, schema_id: str, mode: str = "rdf", prefixes: dict | None = None):
        self.content, self.schema_id, self.mode = content, schema_id, mode
        self.prefixes = {**PREFIXES, **(prefixes or {})}
        self.classes: dict[str, dict] = {}
        self.types: dict[str, dict] = {}
        self.enums: dict[str, dict] = {}
        self.gaps: Counter = Counter()
        self.names = {form["class"]: class_name(local_name(form["class"])) for form in content["class_forms"]}

    def build(self) -> dict:
        for form in self.content["class_forms"]:
            self._form(form)
        if self.mode == "json":
            for name, slots in VALUE_CLASSES.items():
                self.classes[name] = {"attributes": {k: {"range": r} for k, r in slots.items()}}
            self.classes["Any"] = {"class_uri": "linkml:Any"}  # a language map has no LinkML form
        return {
            "id": self.schema_id,
            "name": class_name(self.schema_id.rstrip("/").rsplit("/", 1)[-1]) or "profile",
            "prefixes": self.prefixes,
            "imports": ["linkml:types"],  # shipped with linkml-runtime: never fetched (ADR-0018)
            "default_prefix": self.schema_id,
            "default_range": "string",
            "types": self.types,
            "enums": self.enums,
            "classes": self.classes,
        }

    # --- classes ---------------------------------------------------------------------------------
    def _form(self, form: dict) -> None:
        tree, name = ProfileTree(form["fields"]), self.names[form["class"]]
        attributes = {"id": {"identifier": True, "range": "uriorcurie"}} if self.mode == "rdf" else {}
        attributes.update(self._attributes(tree.root, name))
        for key, prop in LINK_KEYS.items():  # sameAs/seeAlso: outside the fields, on every record
            attributes.setdefault(key, self._link_slot(prop))
        cls = {"class_uri": form["class"], "attributes": attributes}
        if form["class"] == self.content.get("default_class"):
            cls["tree_root"] = True
        annotations = self._form_annotations(form, tree)
        if annotations:
            cls["annotations"] = annotations
        self.classes[name] = cls

    def _form_annotations(self, form: dict, tree: ProfileTree) -> dict:
        out = {}
        if tree.lists:  # a linked list is a view of the child's back reference: no slot of the parent (WP-148 D11)
            self.gaps["linked list (no slot, a view of the child's back reference)"] += len(tree.lists)
            out["cfy_lists"] = ",".join(sorted(tree.lists))
        if form.get("vocabulary_defaults"):
            self.gaps["vocabulary default of a class form"] += len(form["vocabulary_defaults"])
            out["cfy_vocabulary_defaults"] = len(form["vocabulary_defaults"])
        if form.get("groups"):
            out["cfy_groups"] = ",".join(g["id"] for g in form["groups"])
        return out

    def _link_slot(self, prop: str) -> dict:
        if self.mode == "json":
            return {"slot_uri": prop, "multivalued": True, "range": "ReferenceValue", "inlined_as_list": True}
        return {"slot_uri": prop, "multivalued": True, "range": "uriorcurie"}

    def _attributes(self, node: TreeNode, owner: str) -> dict:
        return {child.key: self._slot(child, owner) for child in node.ordered()}

    def _slot(self, node: TreeNode, owner: str) -> dict:
        step, f = node.step, node.field
        slot = {"slot_uri": step["property"]}
        if step.get("inverse"):  # no generator writes sh:inversePath or @reverse: the triple would point the wrong way
            self.gaps["inverse step (written forward)"] += 1
            slot["annotations"] = {"cfy_inverse": True}
        if node.repeat:
            slot["multivalued"] = True
        if node.requirement == "mandatory":
            slot["required"] = True
        elif node.requirement == "recommended":
            slot["recommended"] = True
        if f:
            self._field_metadata(slot, f)
        if node.children or node.section:
            slot["range"] = self._step_class(node, owner)
            slot["inlined"] = True
            if node.repeat:
                slot["inlined_as_list"] = True
        elif f:
            slot.update(self._value_range(f, node))
        return slot

    def _step_class(self, node: TreeNode, owner: str) -> str:
        """An intermediate step or inline section as an in-between class, named by its owner and record key."""
        name = class_name(f"{owner}__{node.key}")
        f, cls = node.field, node.step.get("class") or (node.field or {}).get("target_class")
        attributes = self._attributes(node, name)
        if f and not node.section:  # a field with inner steps keeps its own value (Q167)
            own = "@value" if self.mode == "json" else "value"
            attributes[own] = {"slot_uri": str(RDF.value), **self._value_range(f, None), **_obligation(f)}
            self.gaps["value with parts (own value as an extra slot)"] += 1
        if not cls:
            self.gaps["intermediate step without a class (untyped in-between class)"] += 1
        self.classes[name] = {"attributes": attributes, **({"class_uri": cls} if cls else {})}
        return name

    def _field_metadata(self, slot: dict, f: dict) -> None:
        label, description = f.get("label") or {}, f.get("description") or {}
        if label:
            slot["title"] = label.get("en") or next(iter(label.values()))
        if description:
            slot["description"] = description.get("en") or next(iter(description.values()))
        if (
            len(label) > 1 or len(description) > 1
        ):  # LinkML has one title and description; other languages as annotation
            self.gaps["second label/description language (annotation only)"] += 1
        slot["rank"] = f.get("order", 0)
        notes = {"cfy_widget": f["widget"]}
        if f["obligation"] == "conditional":
            self.gaps["obligation conditional (annotation only)"] += 1
            notes["cfy_obligation"] = "conditional"
        if f.get("group"):
            notes["cfy_group"] = f["group"]
        slot["annotations"] = {**slot.get("annotations", {}), **notes}

    # --- values --------------------------------------------------------------------------------
    def _value_range(self, f: dict, node: TreeNode | None) -> dict:
        kind = f["value_kind"]
        if f.get("options"):
            return {"range": self._enum(f, node)}
        if kind == "concept":
            if f.get("bindings"):  # LinkML's dynamic enums need OAK and an ontology adapter at validation time
                self.gaps["vocabulary binding (annotation only)"] += 1
            return {"range": "ConceptValue", "inlined": True} if self.mode == "json" else {"range": "uriorcurie"}
        if kind == "entity":  # a reference (inline entities are sections)
            if self.mode == "json":
                return {"range": "ReferenceValue", "inlined": True}
            return {"range": self.names.get(f["target_class"], "uriorcurie")}
        if kind == "text_or_uri":
            self.gaps["text-or-URI (name → CRM appellation is our mapping)"] += 1
        return {"range": self._type(f)}

    def _type(self, f: dict) -> str:
        datatype = f.get("datatype")
        if datatype in BUILT_IN:
            return BUILT_IN[datatype]
        if not datatype:
            return DEFAULT_TYPE[f["value_kind"]]
        name = class_name(local_name(datatype))
        self.types.setdefault(name, {"typeof": "string", "uri": datatype})
        return name

    def _enum(self, f: dict, node: TreeNode | None) -> str:
        """Options as an enum: IRIs as `meaning`, literals as permissible values (number options in their canonical form)."""
        name = class_name(f"Options_{node.key if node else 'value'}_{len(self.enums) + 1}")
        values = {}
        for option in f["options"]:
            text, label = option["value"], option.get("label") or {}
            entry = {"meaning": text} if f["value_kind"] in ("uri", "concept") else {}
            if label:
                entry["title"] = label.get("en") or next(iter(label.values()))
            values[text] = entry  # the stored value is the name LinkML checks; `meaning` is what SHACL lists
        if f["value_kind"] == "concept" and self.mode == "json":
            self.gaps["options of a concept field ({uri, label} object vs enum string)"] += 1
        self.enums[name] = {"permissible_values": values}
        return name
