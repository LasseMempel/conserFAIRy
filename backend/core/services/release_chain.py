"""A release and every release it builds on (WP-137, ADR-0029 § 3): read from the snapshots' `imports` (what the data model built
on when it was published, D1), transitively, breadth-first.

`Project.imports` may cycle (CRMsci ↔ CRMinf), so a visited set ends the walk and each release is read once. A release of a project
the user cannot read is skipped as if it did not exist (no hint, as `ReleaseService.imported`); so is an imported version that is
missing. One query per level of the walk. `live` starts from the project's current resources and `Project.imports` instead of a
release (the ontology checks, WP-144).
"""

from functools import reduce
from operator import or_

from django.db.models import Q

from core.models import Project, Release
from core.permissions import ProjectPermissions
from core.services.releases import ReleaseService


class ReleaseChain:
    def __init__(self, release: Release, user=None):
        self.releases = self._walk(release, user)
        self.rows: dict[str, dict] = {}
        self.origin: dict[str, Release] = {}  # per URI the release that defines it (the first in the walk)
        for current in self.releases:
            for uri, row in ReleaseService.resources_by_uri(current).items():
                if uri not in self.rows:
                    self.rows[uri] = row
                    self.origin[uri] = current
        self.namespaces = {current.pk: ReleaseService.namespace(current) for current in self.releases}

    @classmethod
    def live(cls, project: Project, user=None) -> "ReleaseChain":
        """The chain of the project as it is now: an unsaved release holding its current snapshot, never stored."""
        return cls(Release(project=project, version="", snapshot=ReleaseService.snapshot(project)), user)

    @property
    def own(self) -> Release:
        return self.releases[0]

    @staticmethod
    def _walk(release: Release, user) -> list[Release]:
        visible = ProjectPermissions.visible_projects(user if getattr(user, "is_authenticated", False) else None)
        order, seen = [release], {(release.project.slug, release.version)}
        level = [release]
        while level:
            wanted = []
            for current in level:
                for ref in current.snapshot.get("imports") or []:
                    key = (ref.get("project"), ref.get("version"))
                    if key not in seen:
                        seen.add(key)
                        wanted.append(key)
            level = ReleaseChain._fetch(wanted, visible)
            order.extend(level)
        return order

    @staticmethod
    def _fetch(wanted: list[tuple[str, str]], visible) -> list[Release]:
        """The releases `wanted` names, in that order, of readable projects; missing ones are left out."""
        if not wanted:
            return []
        match = reduce(or_, (Q(project__slug=slug, version=version) for slug, version in wanted))
        found = {
            (r.project.slug, r.version): r
            for r in Release.objects.filter(match, project__in=visible).select_related("project")
        }
        return [found[key] for key in wanted if key in found]

    def uri(self, ref: dict | None, defined_in: str) -> str | None:
        """A stored reference of the resource `defined_in` as a full URI: `{"ref": local_id}` under the namespace of the release
        that defines that resource, `{"uri": …}` as it is."""
        if not isinstance(ref, dict):
            return None
        if ref.get("uri"):
            return ref["uri"]
        local = ref.get("ref")
        release = self.origin.get(defined_in, self.own)
        return ReleaseService.uri_in(self.namespaces[release.pk], local) if local else None

    def refs(self, uri: str, key: str) -> list[str]:
        """The full URIs a resource lists under `key` (e.g. `subClassOf`, `domain`)."""
        values = ((self.rows.get(uri) or {}).get("data") or {}).get(key)
        values = values if isinstance(values, list) else [values]
        return [found for found in (self.uri(ref, uri) for ref in values) if found]

    def ancestors(self, uri: str, key: str) -> list[str]:
        """What `uri` lists under `key` (`subClassOf`, `subPropertyOf`), transitively across the chain, nearest first, each once;
        a URI outside the chain is listed but not followed; cycles end the walk."""
        seen, order, level = {uri}, [], [uri]
        while level:
            parents = []
            for current in level:
                for parent in self.refs(current, key):
                    if parent not in seen:
                        seen.add(parent)
                        order.append(parent)
                        parents.append(parent)
            level = parents
        return order

    def source(self, uri: str) -> dict:
        """The release that defines `uri`, as the designer names it (`own` = the release the chain starts from)."""
        release = self.origin.get(uri, self.own)
        project = release.snapshot.get("project") or {}
        return {
            "project": project.get("slug") or release.project.slug,
            "version": release.version,
            "title": project.get("title") or {},
            "own": release.pk == self.own.pk,
        }
