"""Record validation against a profile (WP-017, ADR-0017, ADR-0021).

`check` raises `Invalid` on structure errors (the write is rejected) and returns conformance `issues`
`[{path, level, code, message}]` (JSON pointer, `warning`|`info`, i18n key). Codes: `field.missing`, `field.recommended`,
`concept.free_text`, `concept.unverified`, `binding.outside`, `value.format`, `value.option`, `reference.identifier`. Missing values are reported only where the parent exists
(as the conformance schema's `required`), so an empty record lists the missing fields of its top level.
"""

import re
from datetime import date

from jsonschema import Draft202012Validator

from core.schemas.fields import is_iri
from core.schemas.profiles import option_values
from core.services.errors import Invalid
from core.services.profile_schema import XSD, ProfileSchemaBuilder
from core.services.profile_tree import TreeNode
from core.services.sources.bindings import BindingChecker

MAX_ERRORS = 100
ISO_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def _issue(path: str, level: str, code: str) -> dict:
    return {"path": path, "level": level, "code": code, "message": "issues." + code.replace(".", "_")}


def _pointer(parts) -> str:
    return "".join("/" + str(p).replace("~", "~0").replace("/", "~1") for p in parts)


class RecordValidator:
    def __init__(self, fields: list[dict], groups: list[dict] | None = None, user=None):
        self.builder = ProfileSchemaBuilder(fields, groups)
        self.structure = Draft202012Validator(self.builder.structure())
        self.bindings = BindingChecker(user)

    def check(self, data: dict, bindings: dict[str, list[dict]] | None = None) -> list[dict]:
        """bindings: effective binding overrides by record pointer of the field (WP-064); default: the profile's bindings."""
        errors = sorted(self.structure.iter_errors(data), key=lambda e: list(e.absolute_path))
        if errors:
            raise Invalid(
                "The record does not match the profile structure.",
                [f"{_pointer(e.absolute_path) or '/'}: {e.message[:200]}" for e in errors[:MAX_ERRORS]],
                code="record.structure",
            )
        issues: list[dict] = []
        self._walk(self.builder.tree.root, data, [], issues, bindings or {})
        return issues

    def _walk(self, node: TreeNode, value: dict, at: list, issues: list, bindings: dict) -> None:
        for child in node.ordered():
            item = value.get(child.key)
            if item is None or item == [] or item == "":
                if child.requirement:
                    level, code = (
                        ("warning", "field.missing")
                        if child.requirement == "mandatory"
                        else ("info", "field.recommended")
                    )
                    issues.append(_issue(_pointer(at + [child.key]), level, code))
                continue
            items = list(enumerate(item)) if child.repeat else [(None, item)]
            for index, entry in items:
                where = at + [child.key] + ([index] if index is not None else [])
                if child.children and isinstance(entry, dict):
                    self._walk(child, entry, where, issues, bindings)
                if child.field and not child.section:
                    own = entry.get("@value") if child.children and isinstance(entry, dict) else entry
                    if own is not None:
                        issues += self._value_issues(child.field, own, _pointer(where), bindings)

    def _value_issues(self, f: dict, value, path: str, bindings: dict) -> list[dict]:
        kind = f["value_kind"]
        if kind == "concept":
            if "text" in value:
                return [_issue(path, "warning", "concept.free_text")]
            found = [_issue(path, "info", "concept.unverified")] if value.get("unverified") else []
            return found + self.bindings.check(path, value, bindings.get(path, f.get("bindings", [])))
        if kind == "entity" and "identifier" in value:  # a reference by local ID only (Q40)
            return [_issue(path, "info", "reference.identifier")]
        if kind == "date" and f.get("datatype") == XSD + "date" and not self._iso_date(value):
            return [_issue(path, "warning", "value.format")]
        if kind == "uri" and isinstance(value, str) and not is_iri(value):
            return [_issue(path, "warning", "value.format")]
        if f.get("options") and not self._allowed(value, option_values(f), kind):
            return [_issue(path, "warning", "value.option")]
        return []

    @staticmethod
    def _allowed(value, options: list[str], kind: str) -> bool:
        """Options are stored as strings (`sh:in` literals); number values match them numerically ("1.0" allows 1)."""
        if kind == "number" and isinstance(value, int | float) and not isinstance(value, bool):
            return any(_number(o) == value for o in options)
        return value in options

    @staticmethod
    def _iso_date(value: str) -> bool:
        if not ISO_DATE.fullmatch(value):
            return False
        try:
            date.fromisoformat(value)
        except ValueError:
            return False
        return True


def _number(text: str) -> float | None:
    try:
        return float(text)
    except ValueError:
        return None
