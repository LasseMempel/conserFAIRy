"""A newer edition of a frozen project's source file, applied to its resources (WP-098, ADR-0025 B5, ADR-0004).

Entries are matched by local id (frozen projects keep the file's URIs as local ids, ADR-0020): new ones are added, ones whose type,
data or deprecation differ are changed, active ones missing from the edition are deprecated without a note (published entries are
never deleted; the domain model stores no reason) and a deprecated entry that is back in the edition becomes active again.
The caller holds the project lock and makes the release.
"""

from dataclasses import dataclass, field

from django.db.models import F
from django.utils import timezone

from core.models import Project, Resource, ResourceLink
from core.services.errors import Invalid
from core.services.links import LinkBuilder
from core.services.resources import ResourceService

SAMPLES = 20


@dataclass
class EditionDiff:
    added: list[Resource] = field(default_factory=list)
    changed: list[Resource] = field(default_factory=list)
    reactivated: list[Resource] = field(default_factory=list)
    removed: list[Resource] = field(default_factory=list)
    unchanged: int = 0

    def report(self, version: str, label_field: str) -> dict:
        def part(rows: list[Resource]) -> dict:
            items = sorted(rows, key=lambda r: r.local_id)[:SAMPLES]
            return {
                "total": len(rows),
                "samples": [{"id": r.local_id, "label": r.data.get(label_field) or {}} for r in items],
            }

        return {
            "version": version,
            "added": part(self.added),
            "changed": part(self.changed),
            "reactivated": part(self.reactivated),
            "removed": part(self.removed),
            "unchanged": self.unchanged,
        }


class EditionWriter:
    def __init__(self, project: Project, user=None):
        self.project = project
        self.user = user if getattr(user, "is_authenticated", False) else None

    def apply(self, items: list[tuple[str, str, dict]], deprecations: dict[str, dict | None]) -> EditionDiff:
        cleaned, deprecations = ResourceService(self.project, self.user).clean_batch(items, deprecations, fresh=False)
        current = {r.local_id: r for r in Resource.objects.filter(project=self.project)}
        everything, diff = dict(current), EditionDiff()
        for type_iri, local_id, data in cleaned:
            status = Resource.Status.DEPRECATED if local_id in deprecations else Resource.Status.ACTIVE
            replaced_by = deprecations.get(local_id)
            resource = current.pop(local_id, None)
            if resource is None:
                resource = Resource(
                    project=self.project,
                    type=type_iri,
                    local_id=local_id,
                    data=data,
                    status=status,
                    replaced_by=replaced_by,
                    created_by=self.user,
                )
                diff.added.append(resource)
                everything[local_id] = resource
                continue
            if (resource.type, resource.data, resource.status, resource.replaced_by) == (
                type_iri,
                data,
                status,
                replaced_by,
            ):
                diff.unchanged += 1
                continue
            back = resource.status == Resource.Status.DEPRECATED and status == Resource.Status.ACTIVE
            (diff.reactivated if back else diff.changed).append(resource)
            resource.type, resource.data, resource.status, resource.replaced_by = type_iri, data, status, replaced_by
        for resource in current.values():  # not in the edition
            if resource.status == Resource.Status.ACTIVE:
                resource.status, resource.replaced_by = Resource.Status.DEPRECATED, None
                diff.removed.append(resource)
            else:
                diff.unchanged += 1
        self._write(diff, everything)
        return diff

    def _write(self, diff: EditionDiff, everything: dict[str, Resource]) -> None:
        Resource.objects.bulk_create(diff.added, batch_size=2000)
        touched = diff.changed + diff.reactivated + diff.removed
        now = timezone.now()
        for resource in touched:
            resource.updated_at = now  # bulk_update skips auto_now
        Resource.objects.bulk_update(touched, ["type", "data", "status", "replaced_by", "updated_at"], batch_size=2000)
        ResourceLink.objects.filter(source__in=[r.pk for r in touched]).delete()
        builder = LinkBuilder(self.project, everything.get, self.user)
        links, errors = [], []
        for resource in diff.added + touched:
            built, link_errors = builder.build(resource, resource.data)
            links += built
            errors += [f"{resource.local_id}: {e}" for e in link_errors]
        if errors:
            raise Invalid("Import rejected.", errors[:200], code="import.rejected")
        ResourceLink.objects.bulk_create(links, batch_size=5000)
        Project.objects.filter(pk=self.project.pk).update(revision=F("revision") + 1)  # tree ETags (ADR-0015)
