"""Which records fit a profile release before a (re-)pin (WP-100, ADR-0025 B5, Q43 first step).

Record keys are the local names of path steps (`ProfileTree`), so unchanged paths keep their keys and such records fit as they are.
A record that does not fit names the keys the new release no longer has, by the field label of the release it is pinned to now.
Each record is checked against the class form of its type (WP-148); a record whose class has no class form in the release does not fit.
Mandatory fields that are new in the release only warn (ADR-0017); the report counts the records that would get that warning.
"""

from dataclasses import dataclass, field

from core.models import Resource
from core.services.errors import Invalid
from core.services.profile_tree import ProfileTree, TreeNode
from core.services.record_validation import RecordValidator

MAX_LISTED = 100


def _key_path(pointer: str) -> tuple[str, ...]:
    """`/a/0/b~1c` → ("a", "b/c"): the record keys of a JSON pointer without list indices."""
    parts = [p.replace("~1", "/").replace("~0", "~") for p in pointer.split("/")[1:]]
    return tuple(p for p in parts if not p.isdigit())


def _keys(tree: ProfileTree) -> dict[tuple[str, ...], TreeNode]:
    found: dict[tuple[str, ...], TreeNode] = {}

    def walk(node: TreeNode, at: tuple[str, ...]):
        for child in node.ordered():
            found[at + (child.key,)] = child
            walk(child, at + (child.key,))

    walk(tree.root, ())
    return found


def _label(node: TreeNode | None, key: str) -> dict:
    """The field that ends at this step, else the first field below it (an inner step of a path), else the bare key."""
    while node is not None and node.field is None and node.children:
        node = node.ordered()[0]
    return (node.field.get("label") if node and node.field else None) or {"und": key}


@dataclass
class FitReport:
    total: int = 0
    not_fitting: list[dict] = field(default_factory=list)
    not_fitting_total: int = 0
    new_required: list[dict] = field(default_factory=list)

    @property
    def fits(self) -> bool:
        return self.not_fitting_total == 0

    def as_dict(self) -> dict:
        return {
            "total": self.total,
            "fitting": self.total - self.not_fitting_total,
            "not_fitting": self.not_fitting,
            "not_fitting_total": self.not_fitting_total,
            "new_required": self.new_required,
        }


class RecordFit:
    """Checks records against `fields` of a new release; `old_fields` (the current pin, may be None) give labels and new fields."""

    def __init__(self, fields: list[dict], groups: list[dict], old_fields: list[dict] | None, user=None):
        self.validator = RecordValidator(fields, groups, user)
        self.new_keys = _keys(self.validator.builder.tree)
        self.old_keys = _keys(ProfileTree(old_fields)) if old_fields is not None else {}
        self.first_pin = old_fields is None

    def unknown(self, value, at: tuple[str, ...] = ()) -> list[tuple[str, ...]]:
        """Key paths in the data that the new release has no step for (`@…` keys are values of the step itself)."""
        if isinstance(value, list):
            return [k for item in value for k in self.unknown(item, at)]
        if not isinstance(value, dict):
            return []
        found = []
        for key, item in value.items():
            if key.startswith("@"):
                continue
            path = at + (key,)
            found += self.unknown(item, path) if path in self.new_keys else [path]
        return found

    def check(self, records: list[Resource], label) -> tuple[FitReport, list[list[dict] | None]]:
        """Report plus the new issues per record (None = does not fit). `label(record)` names a record as users know it."""
        report, issues, warned = FitReport(total=len(records)), [], {}
        for record in records:
            try:
                found = self.validator.check(record.data)
            except Invalid as exc:
                issues.append(None)
                self._not_fitting(report, record, label(record), exc)
                continue
            issues.append(found)
            for path in {_key_path(i["path"]) for i in found if i["code"] == "field.missing"}:
                warned[path] = warned.get(path, 0) + 1
        report.new_required = [
            {"label": _label(node, path[-1]), "records": self._warned(warned, path)}
            for path, node in self.new_keys.items()
            if self._newly_mandatory(path, node)
        ]
        return report, issues

    def _not_fitting(self, report: FitReport, record: Resource, name: str | None, exc: Invalid) -> None:
        report.not_fitting_total += 1
        if len(report.not_fitting) >= MAX_LISTED:
            return
        paths = list(dict.fromkeys(self.unknown(record.data)))
        report.not_fitting.append(
            {
                "id": record.local_id,
                "label": name,
                "fields": [_label(self.old_keys.get(p), p[-1]) for p in paths],
                "errors": exc.errors[:5] or [exc.message],
            }
        )

    @staticmethod
    def _warned(warned: dict[tuple[str, ...], int], path: tuple[str, ...]) -> int:
        """A missing field is reported at its first missing step, so a warning at any prefix of its path counts."""
        return sum(count for at, count in warned.items() if path[: len(at)] == at)

    def _newly_mandatory(self, path: tuple[str, ...], node: TreeNode) -> bool:
        if node.requirement != "mandatory" or node.field is None or self.first_pin:
            return False
        old = self.old_keys.get(path)
        return old is None or old.requirement != "mandatory"


class ProfileFit:
    """`RecordFit` per class form: records grouped by type, checked against their class form of `new` (`old`: the current pin)."""

    def __init__(self, new, old, user=None):
        self.new, self.old, self.user = new, old, user

    def check(self, records: list[Resource], label) -> tuple[FitReport, list[list[dict] | None]]:
        report, issues = FitReport(total=len(records)), {}
        by_class: dict[str, list[Resource]] = {}
        for record in records:
            by_class.setdefault(record.type, []).append(record)
        for cls, group in by_class.items():
            form = self.new.forms.get(cls)
            if form is None:
                for record in group:
                    issues[record.pk] = None
                    self._no_form(report, record, label(record))
                continue
            old = self.old.forms.get(cls) if self.old else None
            fit = RecordFit(form.fields, form.groups, old.fields if old else None, self.user)
            part, found = fit.check(group, label)
            issues.update({record.pk: item for record, item in zip(group, found, strict=True)})
            report.not_fitting_total += part.not_fitting_total
            report.not_fitting += part.not_fitting[: MAX_LISTED - len(report.not_fitting)]
            report.new_required += part.new_required
        return report, [issues[record.pk] for record in records]

    @staticmethod
    def _no_form(report: FitReport, record: Resource, name: str | None) -> None:
        report.not_fitting_total += 1
        if len(report.not_fitting) < MAX_LISTED:
            report.not_fitting.append(
                {
                    "id": record.local_id,
                    "label": name,
                    "fields": [],
                    "errors": ["This form release has no class form for the class of this record."],
                }
            )
