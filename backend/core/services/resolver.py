"""The public resolver (WP-038, ADR-0002): every URI in the conserFAIRy namespace answers with a 303 to its app page or its RDF.
URIs are read only by `UriBuilder.split`; a target is built only from the found project, resource and release, never from the
request's text (no open redirect). Unknown, private, unreleased, deleted and foreign-namespace URIs all answer None (404, D3,
D5): private projects are indistinguishable from unknown ones. RDF is that of the latest release (D2; a version IRI: its own
release), HTML always the app page (D4: a version IRI's is the releases page). A format suffix (`.ttl`, `.jsonld`, `.rdf`) picks
the format whatever `Accept` says (D1), but only when the name without it is a known entry: an entry whose own id ends like a
suffix wins."""

from typing import NamedTuple
from urllib.parse import quote, urlencode

from django.conf import settings

from core.models import Project, Release, Resource
from core.schemas.owl import OWL_CLASS
from core.services.errors import NotFound
from core.services.exporters.output import FORMATS
from core.services.identifiers import PlatformPath, UriBuilder
from core.services.project_rdf import DOWNLOADS, RDF_FORMATS
from core.services.projects import ProjectService
from core.services.releases import ReleaseService

HTML = "text/html"
SUFFIXES = {FORMATS[fmt].extension: fmt for fmt in ("ttl", "jsonld", "xml")}
MAX_RANGES = 50


class Accept:
    """The offered media type a client prefers (RFC 9110 § 12.5.1: quality values, `type/*`, `*/*`); ties go to the server's
    order, a missing, empty or unusable header to the first offer. Never raises."""

    @staticmethod
    def ranges(header: str) -> list[tuple[str, float]]:
        ranges = []
        for item in header.split(",")[:MAX_RANGES]:
            media, *params = (part.strip() for part in item.split(";"))
            if media.count("/") != 1:
                continue
            quality = 1.0
            for param in params:
                name, _, value = param.partition("=")
                if name.strip().lower() == "q":
                    quality = Accept._quality(value.strip())
            ranges.append((media.lower(), quality))
        return ranges

    @staticmethod
    def _quality(value: str) -> float:
        try:
            quality = float(value)
        except ValueError:
            return 0.0
        return quality if 0.0 <= quality <= 1.0 else 0.0  # also NaN

    @classmethod
    def choose(cls, header: str | None, offered: list[str]) -> str:
        ranges = cls.ranges(header or "")
        if not ranges:
            return offered[0]

        def quality(media: str) -> float:
            for pattern in (media, media.split("/")[0] + "/*", "*/*"):  # the most specific range decides
                found = [q for name, q in ranges if name == pattern]
                if found:
                    return max(found)
            return 0.0

        best = max(offered, key=quality)  # the first of equal ones: the server's order
        return best if quality(best) > 0 else offered[0]


class Found(NamedTuple):
    """What a URI names, with the format its suffix forces (None: negotiate)."""

    project: Project
    release: Release
    resource: Resource | None
    is_version: bool
    suffix: str | None


class Resolver:
    def __init__(self, user):
        self.user, self.uris = user, UriBuilder()

    def target(self, uri: str, accept: str | None) -> str | None:
        """The URL to redirect to, None for 404."""
        found = self.find(uri)
        if found is None:
            return None
        formats = self._formats(found)
        if found.suffix is not None:
            return self._rdf(found, found.suffix) if found.suffix in formats else None
        offered = [HTML, *(FORMATS[fmt].content_type for fmt in formats)]
        chosen = Accept.choose(accept, offered)
        if chosen == HTML:
            return self._page(found)
        return self._rdf(found, next(fmt for fmt in formats if FORMATS[fmt].content_type == chosen))

    def find(self, uri: str) -> Found | None:
        path = self.uris.split(uri)
        if path is None:
            return None
        if not path.rest:
            return self._find_project(path)
        project = self._project(path, path.slug)
        release = ReleaseService.latest(project) if project else None
        if release is None:  # nothing published: as unknown (D2, D3)
            return None
        if len(path.rest) == 1:
            return self._find_resource(project, release, path.rest[0])
        if len(path.rest) == 2 and path.rest[0] == "version":
            return self._find_version(project, path.rest[1])
        return None

    def _find_project(self, path: PlatformPath) -> Found | None:
        for slug, suffix in self._names(path.slug):
            project = self._project(path, slug)
            if project is not None:
                release = ReleaseService.latest(project)
                return Found(project, release, None, False, suffix) if release else None
        return None

    def _find_resource(self, project: Project, release: Release, name: str) -> Found | None:
        released = ReleaseService.latest_local_ids(project)
        for local_id, suffix in self._names(name):
            resource = Resource.objects.filter(project=project, local_id=local_id, local_id__in=released).first()
            if resource is not None:
                return Found(project, release, resource, False, suffix)
        return None

    def _find_version(self, project: Project, name: str) -> Found | None:
        for version, suffix in self._names(name):
            release = Release.objects.filter(project=project, version=version).first()
            if release is not None:
                return Found(project, release, None, True, suffix)
        return None

    @staticmethod
    def _names(name: str) -> list[tuple[str, str | None]]:
        """The name as it is, then without a format suffix (D1: the name as it is wins)."""
        stem, dot, extension = name.rpartition(".")
        return [(name, None), *([(stem, SUFFIXES[extension])] if dot and stem and extension in SUFFIXES else [])]

    def _project(self, path: PlatformPath, slug: str) -> Project | None:
        """The readable project of that slug and segment in the conserFAIRy namespace (D5), else None."""
        try:
            project, _ = ProjectService(self.user).get(slug)
        except NotFound:
            return None
        named = PlatformPath(path.segment, slug, ())
        own_namespace = project.namespace and project.namespace != self.uris.conserfairy_namespace(project)
        return project if named.is_of(project) and not own_namespace else None

    @staticmethod
    def _formats(found: Found) -> tuple[str, ...]:
        if found.resource is not None:
            return RDF_FORMATS  # the entry and record routes (WP-212)
        return tuple(fmt for fmt in DOWNLOADS[found.project.kind].FORMATS if FORMATS[fmt].rdflib)

    @staticmethod
    def _url(path: str, query: dict | None = None) -> str:
        """An absolute URL in the app (`FRONTEND_BASE_URL` carries the path prefix): settings and quoted parts only."""
        return settings.FRONTEND_BASE_URL.rstrip("/") + path + (f"?{urlencode(query)}" if query else "")

    def _page(self, found: Found) -> str | None:
        project, resource = found.project, found.resource
        base = f"/p/{quote(project.slug, safe='')}"
        if found.is_version:
            return self._url(f"{base}/releases")
        if resource is None:
            return self._url(base)
        if project.kind == Project.Kind.DOCUMENTATION:
            return self._url(f"{base}/records/{quote(resource.local_id, safe='')}")
        section = {Project.Kind.VOCABULARY: "concepts", Project.Kind.ONTOLOGY: "classes"}.get(project.kind)
        if section == "classes" and resource.type != OWL_CLASS:
            section = "properties"
        return self._url(f"{base}/{section}", {"item": resource.local_id}) if section else None

    def _rdf(self, found: Found, fmt: str) -> str:
        project, resource = found.project, found.resource
        release = f"/api/projects/{quote(project.slug, safe='')}/releases/{quote(found.release.version, safe='')}"
        if resource is None:
            return self._url(f"{release}/rdf", {"format": fmt})
        if project.kind == Project.Kind.DOCUMENTATION:
            return self._url(f"{release}/records/{quote(resource.local_id, safe='')}/rdf", {"format": fmt})
        return self._url(f"{release}/resources/item/rdf", {"id": resource.local_id, "format": fmt})
