"""Codes a file gives its entries (`skos:notation`, stored in `data.notation`; ADR-0011, Q183, Q184): kept whether an entry keeps
the file's address or moves to a conserFAIRy one, unique per project, fixed once stored."""

from collections import Counter

from core.models import Project, Resource
from core.services.errors import Conflict
from core.services.identifiers import LEGACY, is_absolute_uri
from core.services.importers.mapping_header import MAX_LISTED


class FileCodes:
    def __init__(self, project: Project):
        self.project = project

    def clean(self, items: list[tuple[str, str, dict]]) -> dict | None:
        """Drops, in place, a code equal to its own local id (it is derived, ADR-0011) and every code that is not unique: shared
        by two or more entries of the batch, or equal to another entry's local id or to a code already in the project (outside
        the batch, e.g. entries an edition leaves). Those entries show their local id. Returns the report part `codes`, None
        when the file gives no codes."""
        ids = {lid for _, lid, _ in items}
        for _, lid, data in items:
            if data.get("notation") == lid:
                data.pop("notation")
        coded = [data for _, _, data in items if data.get("notation")]
        if not coded:
            return None
        counts = Counter(data["notation"] for data in coded)
        taken = ids | self._outside(ids)
        repeated = sorted(code for code, count in counts.items() if count > 1 or code in taken)
        for data in coded:
            if data["notation"] in repeated:
                data.pop("notation")
        kept = [data["notation"] for data in coded if "notation" in data]
        unusual = sorted({code for code in kept if not LEGACY.fullmatch(code)})
        return {
            "kept": len(kept),
            "repeated": repeated[:MAX_LISTED],
            "repeated_total": len(repeated),
            "unusual": unusual[:MAX_LISTED],
            "unusual_total": len(unusual),
        }

    def _outside(self, ids: set[str]) -> set[str]:
        rows = Resource.objects.filter(project=self.project).exclude(local_id__in=ids)
        codes = rows.filter(data__has_key="notation").values_list("data__notation", flat=True)
        return set(rows.values_list("local_id", flat=True)) | {code for code in codes if isinstance(code, str)}

    @staticmethod
    def keep(resource: Resource, clean: dict) -> None:
        """An edit never changes an entry's code (ADR-0011: fixed once set): the stored code, else the notation (= local id), else
        none for a kept URI. A sent code must equal it; the stored one stays in the data, a derived one is never stored."""
        stored = resource.data.get("notation")
        current = stored or (None if is_absolute_uri(resource.local_id) else resource.local_id)
        if clean.pop("notation", None) not in (None, current):
            raise Conflict("The notation is fixed once the resource exists.", code="resource.notation_fixed")
        if stored:
            clean["notation"] = stored
