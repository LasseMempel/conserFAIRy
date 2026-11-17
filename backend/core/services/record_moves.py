"""Address changes of records (WP-141, ADR-0028 § 2, ADR-0004).

A record in no release follows its identifier: a changed identifier gives it a new address `<word>/<id>` (the word stays the
record's own, D4), its own referrers are rewritten to it and other projects' links are detached as on delete (D1). A released
record keeps its address; a wrong one is fixed by `replace`: a new record with the corrected address, the old one deprecated with
`replaced_by`, own referrers moved to the new one; other projects' links stay on the old record (D2). Callers hold the project lock
and the record row (lock order: project → record → referrers, WP-155 D7).
"""

from django.utils import timezone

from core.models import Project, Resource, ResourceLink
from core.services.errors import Conflict
from core.services.graph import GraphService
from core.services.identifiers import UriBuilder
from core.services.record_addresses import RecordAddress
from core.services.record_forms import FormView
from core.services.releases import ReleaseService


class RecordMoves:
    def __init__(self, project: Project):
        self.project = project
        self.namespace = UriBuilder().project_namespace(project)

    @staticmethod
    def wanted(record: Resource, form: FormView, data: dict) -> str:
        """The address `data` gives the record: its own word and the normalised identifier; without an identifier (or without an
        identifier field) the current address stays, so a generated UUID never changes."""
        found = (
            RecordAddress.normalise(RecordAddress.identifier(data, form.identifier_field))
            if form.identifier_field
            else None
        )
        word = record.local_id.split("/", 1)[0]
        return f"{word}/{found}" if found else record.local_id

    def released(self, record: Resource) -> bool:
        return ReleaseService.contains(self.project, record.local_id)

    def require_free(self, address: str) -> None:
        if Resource.objects.filter(project=self.project, local_id=address).exists():
            raise Conflict(
                f"The address {address} is already taken; change the identifier.",
                field="data",
                code="record.address_taken",
                params={"address": address},
            )

    def check_rename(self, record: Resource, address: str) -> None:
        """Before an update moves `record` to `address`: refused for released records (D2) and for taken addresses."""
        if self.released(record):
            raise Conflict(
                "This record is part of a release; its address stays. Replace it to correct the address.",
                field="data",
                code="record.address_released",
                params={"address": record.local_id, "wanted": address},
            )
        self.require_free(address)

    def renamed(self, record: Resource, old: str) -> None:
        """After `record` moved from `old`: own referrers follow, other projects' links are detached (D1)."""
        GraphService.detach_foreign_links(self.project, record)
        self._move_referrers(record, old, record)

    def replaced(self, old: Resource, new: Resource) -> None:
        """`old` (released) is deprecated and replaced by `new`; own referrers move to `new`, foreign links stay (D2)."""
        self._move_referrers(old, old.local_id, new)
        old.status = Resource.Status.DEPRECATED
        old.replaced_by = {"ref": new.local_id}
        old.save(update_fields=["status", "replaced_by", "updated_at"])

    def _move_referrers(self, target: Resource, old: str, new: Resource) -> None:
        """Own records linking to `target` (at address `old`) point to `new`: their `{ref}` values (nested parts and lists too),
        `{uri}` values naming the old address and `replaced_by` entries; their link rows follow."""
        old_uri, new_uri = self.namespace + old, self.namespace + new.local_id
        referrers = (
            GraphService.referrers(target)
            .filter(project=self.project)
            .exclude(pk=new.pk)
            .select_for_update()
            .order_by("pk")
        )
        now = timezone.now()
        for referrer in referrers:
            data = self._rewritten(referrer.data, old, new.local_id, old_uri, new_uri)
            Resource.objects.filter(pk=referrer.pk).update(data=data, updated_at=now)
        rows = ResourceLink.objects.filter(source__project=self.project, target=target).exclude(
            source__in=[target, new]
        )
        rows.filter(target_uri=old_uri).update(target=new, target_uri=new_uri)
        rows.update(target=new)
        Resource.objects.filter(project=self.project, replaced_by={"ref": old}).exclude(pk=target.pk).update(
            replaced_by={"ref": new.local_id}
        )

    @classmethod
    def _rewritten(cls, value, old: str, new: str, old_uri: str, new_uri: str):
        if isinstance(value, list):
            return [cls._rewritten(v, old, new, old_uri, new_uri) for v in value]
        if not isinstance(value, dict):
            return value
        if value.get("ref") == old:
            return {**value, "ref": new}
        if value.get("uri") == old_uri:
            return {**value, "uri": new_uri}
        return {key: cls._rewritten(v, old, new, old_uri, new_uri) for key, v in value.items()}
