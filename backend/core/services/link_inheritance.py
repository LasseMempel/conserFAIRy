"""A replacement inherits the project's own links (ADR-0031 § 4–6, WP-189): one code path for every kind of resource.

Deprecating with an internal `replaced_by` rewrites every `{ref}` naming the old resource in the data of the project's other
active resources to the replacement, in the deprecating transaction; the caller's `write` stores the new data and rewrites the
link rows from it (resources: `LinkBuilder`, records: `RecordLinks`). `{uri}` values and the data of other projects are never
touched: their links reach the replacement through `replaced_by`. A moved link is not kept; the releases keep the old state (§ 6).
Lock order: project row and old resource (caller), then the referrers in pk order (WP-155 D7).
"""

from collections.abc import Callable

from core.models import Project, Resource
from core.services.errors import ErrorItem, Invalid
from core.services.graph import GraphService


class LinkInheritance:
    def __init__(self, project: Project):
        self.project = project

    def replacement(self, old: Resource, replaced_by: dict | None, label) -> Resource | None:
        """The resource of this project an internal `replaced_by` names (`{uri}` or none: None); itself, a missing or a
        deprecated one is refused. `label`: the old resource's name in messages (ADR-0027)."""
        ref = (replaced_by or {}).get("ref")
        if ref is None:
            return None
        if ref == old.local_id:
            item = ErrorItem(
                "replaced_by: a resource cannot replace itself", "import.replaces_itself", {"label": label}
            )
            raise Invalid("Invalid replacement.", [item], code="resource.replacement")
        target = Resource.objects.filter(project=self.project, local_id=ref, status=Resource.Status.ACTIVE).first()
        if target is None:
            item = ErrorItem(
                f"replaced_by: no entry {ref!r} in use in this project", "resource.replacement_unknown", {"id": ref}
            )
            raise Invalid("Invalid replacement.", [item], code="resource.replacement")
        return target

    def inherit(self, old: Resource, new: Resource, write: Callable[[Resource, dict], None]) -> list[Resource]:
        """Every active resource of this project linking to `old` (but `new`, which would link to itself) gets `new` in its data
        where it named `old`; returns the rewritten ones."""
        referrers = (
            GraphService.referrers(old)
            .filter(project=self.project, status=Resource.Status.ACTIVE)
            .exclude(pk=new.pk)
            .select_for_update()
            .order_by("pk")
        )
        moved = []
        for referrer in referrers:
            data = self.moved(referrer.data, old.local_id, new.local_id)
            if data != referrer.data:
                write(referrer, data)
                moved.append(referrer)
        return moved

    @classmethod
    def moved(cls, value, old_id: str, new_id: str):
        """`value` with every `{"ref": old_id}` as `{"ref": new_id}`; a list that already named the replacement keeps it once."""
        if isinstance(value, dict):
            if value == {"ref": old_id}:
                return {"ref": new_id}
            return {key: cls.moved(item, old_id, new_id) for key, item in value.items()}
        if isinstance(value, list):
            out: list = []
            for item in (cls.moved(entry, old_id, new_id) for entry in value):
                if not (item == {"ref": new_id} and item in out):
                    out.append(item)
            return out
        return value
