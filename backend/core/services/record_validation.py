"""Record validation against a profile (WP-017, ADR-0017, ADR-0021).

`check` raises `Invalid` on structure errors (the write is rejected) and returns conformance `issues`
`[{path, level, code, message}]` (JSON pointer, `violation`|`warning`, i18n key; the level follows what is wrong, WP-213, the
same as the SHACL report: a missing mandatory value, a value of the wrong kind or outside the form's rules is a violation, the
rest a warning; neither blocks the write). Codes: `field.missing`, `field.recommended`,
`concept.free_text`, `concept.unverified`, `binding.outside`, `value.format`, `value.option`, `reference.identifier`. Missing values are reported only where the parent exists
(as the conformance schema's `required`), so an empty record lists the missing fields of its top level.
"""

from jsonschema import Draft202012Validator

from core.schemas.fields import is_iri
from core.schemas.profiles import LITERAL_KINDS, option_values
from core.services.errors import Invalid
from core.services.profile_schema import ProfileSchemaBuilder
from core.services.profile_tree import TreeNode
from core.services.record_values import is_empty, is_number, lexical, pointer
from core.services.sources.bindings import BindingChecker

MAX_ERRORS = 100


def issue(path: str, level: str, code: str) -> dict:
    return {"path": path, "level": level, "code": code, "message": "issues." + code.replace(".", "_")}


class RecordValidator:
    def __init__(self, fields: list[dict], pages, groups: list[dict] | None = None, user=None):
        """`pages`: the classes with a class form in the profile the fields belong to (they decide parts and links)."""
        self.builder = ProfileSchemaBuilder(fields, pages, groups)
        self.structure = Draft202012Validator(self.builder.structure())
        self.bindings = BindingChecker(user)

    def check(self, data: dict, bindings: dict[str, list[dict]] | None = None) -> list[dict]:
        """bindings: effective binding overrides by record pointer of the field (WP-064); default: the profile's bindings."""
        errors = sorted(self.structure.iter_errors(data), key=lambda e: list(e.absolute_path))
        if errors:
            raise Invalid(
                "The record does not match the profile structure.",
                [f"{pointer(e.absolute_path) or '/'}: {e.message[:200]}" for e in errors[:MAX_ERRORS]],
                code="record.structure",
            )
        issues: list[dict] = []
        self._walk(self.builder.tree.root, data, [], issues, bindings or {})
        return issues

    def _walk(self, node: TreeNode, value: dict, at: list, issues: list, bindings: dict) -> None:
        for child in node.ordered():
            item = value.get(child.key)
            if is_empty(item, child):  # the writer skips the same values (AUDIT-12)
                self._missing(child, at + [child.key], issues)
                continue
            items = list(enumerate(item)) if child.repeat else [(None, item)]
            for index, entry in items:
                if is_empty(entry, child):
                    continue
                where = at + [child.key] + ([index] if index is not None else [])
                if child.children and isinstance(entry, dict):
                    self._walk(child, entry, where, issues, bindings)
                if child.field and not child.section:
                    own = entry.get("@value") if child.children and isinstance(entry, dict) else entry
                    if is_empty(own):  # a field with inner steps needs its own value too (AUDIT-13)
                        self._missing(child, where, issues)
                    else:
                        issues += self._value_issues(child.field, own, pointer(where), bindings)

    @staticmethod
    def _missing(node: TreeNode, at: list, issues: list) -> None:
        if node.requirement:
            mandatory = node.requirement == "mandatory"
            code = "field.missing" if mandatory else "field.recommended"
            issues.append(issue(pointer(at), "violation" if mandatory else "warning", code))

    def _value_issues(self, f: dict, value, path: str, bindings: dict) -> list[dict]:
        kind = f["value_kind"]
        if kind == "concept":
            if "text" in value:
                return [issue(path, "warning", "concept.free_text")]
            found = [issue(path, "warning", "concept.unverified")] if value.get("unverified") else []
            return found + self.bindings.check(path, value, bindings.get(path, f.get("bindings", [])))
        if kind == "entity" and "identifier" in value:  # a reference by local ID only (Q40)
            return [issue(path, "warning", "reference.identifier")]
        if kind in LITERAL_KINDS and lexical(value, f.get("datatype")) is None:
            return [issue(path, "violation", "value.format")]
        if kind == "uri" and isinstance(value, str) and not is_iri(value):
            return [issue(path, "violation", "value.format")]
        if f.get("options") and not self._allowed(value, option_values(f), f.get("datatype")):
            return [issue(path, "violation", "value.option")]
        return []

    @staticmethod
    def _allowed(value, options: list[str], datatype: str | None) -> bool:
        """Options are stored as strings in their canonical form (`sh:in` literals, numbers normalised on save, D3): a value
        matches by its lexical form, as in the SHACL report (AUDIT-25)."""
        return (lexical(value, datatype) if is_number(value) else value) in options
