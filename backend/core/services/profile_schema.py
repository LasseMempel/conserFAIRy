"""Profile → JSON Schemas (2020-12) and UI schema for the form renderer (WP-017, ADR-0003, ADR-0017, ADR-0021).

- structure: types, arrays for repeating steps, nested objects, value shapes, no unknown keys. Violations block a write.
  Formats (`date`, `uri`) are annotations only here; a malformed date or `uri` field is a conformance warning (dirty data is
  accepted, Q32). Concept and reference IRIs must match `IRI_PATTERN` (Q45).
- conformance: the structure schema plus `required`/`minItems` for steps owned by mandatory or recommended fields.
- ui: rjsf-style (`ui:order`, `ui:title`, `ui:widget`, `items`), as in the WP-019 spike, plus profile details (`ui:obligation`, `ui:group`,
  `ui:bindings`, `ui:options`, `ui:targetClass`, `ui:relation`: `part` | `records`, WP-227); intermediate steps without an own
  field have `ui:step: true`. `ui:lists`: the links stored in the target records (no key in the data) in field order: `key` as in `RecordOut.linked`, title,
  obligation, target class and `back`, the record key path of the back reference in the child (WP-156).
- `sameAs`/`seeAlso` (`LINK_KEYS`, ADR-0028 § 11–12): top-level keys of every record, outside the class form's fields (no
  obligation, no SHACL shape, no UI entry): lists of up to `LINKS_MAX` `{ref}` | `{uri, label}` (WP-140).
"""

from core.schemas.fields import IRI_PATTERN
from core.schemas.profiles import field_options
from core.services.profile_tree import PART, ProfileTree, TreeNode, local_name
from core.services.record_values import XSD

DIALECT = "https://json-schema.org/draft/2020-12/schema"
# Part of the schema ETags: bump when the generated schemas change, so cached client copies are refetched.
SCHEMA_VERSION = 9
IRI = {
    "type": "string",
    "format": "uri",
    "maxLength": 2000,
    "pattern": IRI_PATTERN,
}  # concept/reference IRIs: bad ones block (Q45)
LANG_MAP = {
    "type": "object",
    "propertyNames": {"pattern": "^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$"},
    "additionalProperties": {"type": "string", "maxLength": 500},
}
LINK_KEYS = {  # record key → property: the same thing, or a cautious "describes the same thing, not checked"
    "sameAs": "http://www.w3.org/2002/07/owl#sameAs",
    "seeAlso": "http://www.w3.org/2000/01/rdf-schema#seeAlso",
}
LINKS_MAX = 50
DEFS = {
    # ADR-0021: a picked concept, a manually entered URI (unverified) or free text
    "concept": {
        "oneOf": [
            {
                "type": "object",
                "required": ["uri"],
                "additionalProperties": False,
                "properties": {"uri": IRI, "label": LANG_MAP, "unverified": {"type": "boolean"}},
            },
            {
                "type": "object",
                "required": ["text"],
                "additionalProperties": False,
                "properties": {
                    "text": {"type": "string", "minLength": 1, "maxLength": 2000},
                    "lang": {"type": "string", "maxLength": 20},
                },
            },
        ]
    },
    # ADR-0003: a separate record of this project, any URI, or a local/legacy identifier without either (WP-024, Q40)
    "reference": {
        "oneOf": [
            {
                "type": "object",
                "required": ["ref"],
                "additionalProperties": False,
                "properties": {"ref": {"type": "string", "minLength": 1, "maxLength": 2000}},
            },
            {  # another project's record or a foreign address, with its name as it was when linked (ADR-0028 § 7)
                "type": "object",
                "required": ["uri"],
                "additionalProperties": False,
                "properties": {"uri": IRI, "label": LANG_MAP},
            },
            {
                "type": "object",
                "required": ["identifier"],
                "additionalProperties": False,
                "properties": {"identifier": {"type": "string", "minLength": 1, "maxLength": 200}},
            },
        ]
    },
}

DEFS["link"] = {
    "oneOf": DEFS["reference"]["oneOf"][:2]
}  # a record of this project or an address with its name (WP-139)
LINKS = {"type": "array", "maxItems": LINKS_MAX, "items": {"$ref": "#/$defs/link"}}


def scalar_schema(f: dict) -> dict:
    kind, datatype = f["value_kind"], f.get("datatype")
    if kind == "number":
        return {"type": "integer" if datatype == XSD + "integer" else "number"}
    if kind == "date":
        return {"type": "string", "maxLength": 100, **({"format": "date"} if datatype == XSD + "date" else {})}
    if kind == "text" and datatype == XSD + "boolean":
        return {"type": "boolean"}
    if kind == "uri":
        return {"type": "string", "format": "uri", "maxLength": 2000}
    if kind == "concept":
        return {"$ref": "#/$defs/concept"}
    if kind == "entity":  # only references reach here; inline sections are objects
        return {"$ref": "#/$defs/reference"}
    return {"type": "string", "maxLength": 10_000}


class ProfileSchemaBuilder:
    def __init__(self, fields: list[dict], pages, groups: list[dict] | None = None):
        self.tree = ProfileTree(fields, pages)
        self.groups = groups or []

    def structure(self) -> dict:
        return self._document(conformance=False)

    def conformance(self) -> dict:
        return self._document(conformance=True)

    def _document(self, conformance: bool) -> dict:
        root = self._object(self.tree.root, conformance)
        own = root["properties"]  # a field of the same key wins
        root["properties"] = {**own, **{key: LINKS for key in LINK_KEYS if key not in own}}
        return {"$schema": DIALECT, **root, "$defs": DEFS}

    def _object(self, node: TreeNode, conformance: bool) -> dict:
        schema = {
            "type": "object",
            "additionalProperties": False,
            "properties": {child.key: self._schema(child, conformance) for child in node.ordered()},
        }
        if node.field and not node.section:  # a field that also has inner steps keeps its own value under "@value"
            schema["properties"]["@value"] = scalar_schema(node.field)
        required = [child.key for child in node.ordered() if conformance and child.requirement]
        if required:
            schema["required"] = required
        return schema

    def _schema(self, node: TreeNode, conformance: bool) -> dict:
        value = self._object(node, conformance) if node.children or node.section else scalar_schema(node.field)
        if not node.repeat:
            return value
        return {"type": "array", "items": value, **({"minItems": 1} if conformance and node.requirement else {})}

    # --- UI schema -----------------------------------------------------------------------------
    def ui(self) -> dict:
        return {"ui:groups": self.groups, "ui:lists": self._ui_lists(), **self._ui_object(self.tree.root)}

    def _ui_lists(self) -> list[dict]:
        lists = sorted(self.tree.lists.items(), key=lambda item: item[1].get("order", 0))
        return [
            {
                "key": key,
                "ui:title": f.get("label") or {},
                "ui:obligation": f["obligation"],
                "ui:targetClass": f["target_class"],
                "back": "/".join(
                    ("" if s.get("inverse") else "^") + local_name(s["property"]) for s in reversed(f["path"])
                ),
            }
            for key, f in lists
        ]

    def _ui_object(self, node: TreeNode) -> dict:
        return {
            "ui:order": [child.key for child in node.ordered()],
            **{child.key: self._ui(child) for child in node.ordered()},
        }

    def _ui(self, node: TreeNode) -> dict:
        f = node.field
        entry: dict = (
            {"ui:step": True}
            if f is None
            else {
                key: value
                for key, value in {
                    "ui:title": f.get("label"),
                    "ui:description": f.get("description"),
                    "ui:widget": f["widget"],
                    "ui:obligation": f["obligation"],
                    "ui:group": f.get("group"),
                    "ui:options": field_options(f),
                    "ui:bindings": f.get("bindings"),
                    "ui:targetClass": f.get("target_class"),
                    "ui:relation": node.relation and ("part" if node.relation == PART else "records"),
                }.items()
                if value
            }
        )
        if node.children:
            inner = self._ui_object(node)
            entry.update({"items": inner} if node.repeat else inner)
        return entry
