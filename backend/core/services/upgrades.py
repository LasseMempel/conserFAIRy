"""Compatibility of what a project uses with a newer release of what it builds on (WP-099, ADR-0025 B5).

Elements are compared by resource URI (Q80, `ReleaseService.resources_by_uri`). An element the current release defines and the new one
does not is missing (blocks); one the new release marks deprecated warns. Elements neither release defines (e.g. CIDOC CRM terms an
ontology imports) are left alone: the import report already lists them, and an upgrade does not change them. WP-110 passes the reused
elements of an ontology the same way.
"""

from dataclasses import dataclass, field

from core.models import Release
from core.services.profile_tree import local_name
from core.services.releases import ReleaseService

MAX_LISTED = 100


@dataclass
class Use:
    """Where an element is used: field labels (lang maps); `root` = the class of a class form."""

    fields: list[dict] = field(default_factory=list)
    root: bool = False


@dataclass
class UpgradeReport:
    missing: list[dict] = field(default_factory=list)
    deprecated: list[dict] = field(default_factory=list)

    @property
    def fits(self) -> bool:
        return not self.missing

    def as_dict(self) -> dict:
        return {
            "missing": self.missing[:MAX_LISTED],
            "missing_total": len(self.missing),
            "deprecated": self.deprecated[:MAX_LISTED],
            "deprecated_total": len(self.deprecated),
        }


class UpgradeCheck:
    def __init__(self, current: Release, target: Release):
        self.old = ReleaseService.resources_by_uri(current)
        self.new = ReleaseService.resources_by_uri(target)

    def check(self, used: dict[str, Use]) -> UpgradeReport:
        report = UpgradeReport()
        for uri in sorted(used):
            row = self.new.get(uri)
            if row is None and uri in self.old:
                report.missing.append(self._entry(uri, self.old[uri], used[uri]))
            elif row is not None and row.get("status") == "deprecated":
                report.deprecated.append(self._entry(uri, row, used[uri]))
        return report

    @staticmethod
    def _entry(uri: str, row: dict, use: Use) -> dict:
        label = (row.get("data") or {}).get("label") or {"und": local_name(uri)}
        return {"uri": uri, "label": label, "fields": use.fields, "root": use.root}

    @staticmethod
    def profile_uses(class_forms: list[dict]) -> dict[str, Use]:
        """Every class of a class form, every path step property and class and every target class, with the fields that use
        them (B5)."""
        used: dict[str, Use] = {form["class"]: Use(root=True) for form in class_forms}
        for f in (f for form in class_forms for f in form["fields"]):
            label = f.get("label") or {}
            uris = [u for step in f["path"] for u in (step["property"], step.get("class")) if u] + [
                f.get("target_class")
            ]
            for uri in dict.fromkeys(u for u in uris if u):
                entry = used.setdefault(uri, Use())
                if label not in entry.fields:
                    entry.fields.append(label)
        return used
