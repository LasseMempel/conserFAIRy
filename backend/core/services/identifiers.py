"""Notations and URIs (ADR-0002, docs/domain-model.md § Identifiers)."""

import posixpath
import random
import re
from typing import NamedTuple
from urllib.parse import unquote, urlsplit

from django.conf import settings
from django.db.models import Q

from core.models import Organisation, Project, Release, Resource
from core.services.errors import Conflict, ErrorItem, Invalid

ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
LENGTH = 6
STRICT = re.compile(rf"^[{ALPHABET}]{{{LENGTH}}}$")
# A record as a path parameter: its notation (records are minted through the API only, ADR-0031 § 1).
NOTATION_PATTERN = STRICT.pattern
LEGACY = re.compile(r"^[A-Za-z0-9._~-]{1,100}$")
# A full address starts with a scheme (RFC 3986 § 3.1), the same rule as the browser's `isAbsoluteId` (Q180). Notations never
# contain `:`, so no notation matches.
SCHEME = r"[A-Za-z][A-Za-z0-9+.-]*:"
ABSOLUTE = re.compile(rf"^{SCHEME}")
# The same rule as an ORM filter: kept original URIs (ADR-0020) among a project's local ids.
KEPT_URI = Q(local_id__regex=ABSOLUTE.pattern)
# An entry of a vocabulary or ontology as a query parameter (WP-212): a notation (minted or imported) or a kept URI (ADR-0020)
# without the characters `is_valid_iri` refuses.
ENTRY_ID_PATTERN = r"^(?:[A-Za-z0-9._~-]{1,100}|" + SCHEME + r'[^\x00-\x20<>"{}|\\^`\x7f]{1,1990})$'
DEFAULT_PORTS = {"http": 80, "https": 443}


class NotationGenerator:
    MAX_ATTEMPTS = 20

    def __init__(self, rng: random.Random | None = None):
        self.rng = rng or random.SystemRandom()

    def _candidate(self) -> str:
        return "".join(self.rng.choice(ALPHABET) for _ in range(LENGTH))

    @staticmethod
    def taken(project: Project, notation: str) -> bool:
        """A local id or a stored code of `project`: minting never repeats either (codes are unique per project, Q184)."""
        return Resource.objects.filter(Q(local_id=notation) | Q(data__notation=notation), project=project).exists()

    def generate(self, project: Project, reserved: set[str] = frozenset()) -> str:
        """A notation unused in `project` (and not in `reserved`, e.g. the rest of an import batch)."""
        for _ in range(self.MAX_ATTEMPTS):
            candidate = self._candidate()
            if candidate not in reserved and not self.taken(project, candidate):
                return candidate
        raise Conflict(
            f"Could not find a free notation after {self.MAX_ATTEMPTS} attempts.", code="resource.notation_exhausted"
        )

    def batch(self, count: int, reserved: set[str] = frozenset()) -> list[str]:
        """`count` distinct notations for a project that has no resources yet (an import before it is stored, WP-219), none of
        them in `reserved` (the codes the file gives its entries, Q184)."""
        found: dict[str, None] = {}
        while len(found) < count:
            candidate = self._candidate()
            if candidate not in reserved:
                found[candidate] = None
        return list(found)

    def claim(self, project: Project, notation: str | None) -> str:
        """The local id of a resource created through the API, records included (ADR-0031 § 1): the typed notation if valid and
        free, else a generated one."""
        if not notation:
            return self.generate(project)
        self.validate(notation)
        if self.taken(project, notation):
            raise Conflict(
                f"A resource {notation!r} already exists in this project.",
                code="resource.exists",
                params={"id": notation},
            )
        return notation

    @staticmethod
    def validate(notation: str, allow_legacy: bool = False) -> str:
        if STRICT.fullmatch(notation) or (allow_legacy and LEGACY.fullmatch(notation)):
            return notation
        rule = f"{LENGTH} characters from {ALPHABET}"
        item = ErrorItem(
            f"notation: {notation!r} must be {rule}",
            "resource.notation_rule",
            {"notation": notation[:100], "length": LENGTH, "alphabet": ALPHABET},
        )
        raise Invalid("Invalid notation.", [item], code="resource.notation_invalid")


def is_absolute_uri(value: str) -> bool:
    """Kept original URIs are stored as the full URI in `local_id` (ADR-0020); minted ids are notations."""
    return bool(ABSOLUTE.match(value))


_NOT_IN_IRI = re.compile(r'[\x00-\x20<>"{}|\\^`\x7f]')


def is_valid_iri(value: str) -> bool:
    """An absolute IRI that RDF serializers accept (no whitespace, controls or IRI-excluded characters such as `<`, `>`, `"`),
    so dirty stored values never break an export."""
    return is_absolute_uri(value) and not _NOT_IN_IRI.search(value)


def same_iri(a: str, b: str) -> bool:
    """Ontology/scheme IRIs are written with and without a trailing '/' or '#' (e.g. `http://www.cidoc-crm.org/cidoc-crm/`)."""
    return a.rstrip("/#") == b.rstrip("/#")


def _authority(uri: str) -> tuple[str, str, int | None] | None:
    """(scheme, host, port) with default ports dropped; None for anything but a well-formed http(s) URI."""
    try:
        parts = urlsplit(uri)
        port = parts.port
    except ValueError:
        return None
    scheme = parts.scheme.lower()
    if scheme not in DEFAULT_PORTS or not parts.hostname:
        return None
    return scheme, parts.hostname.rstrip("."), None if port == DEFAULT_PORTS[scheme] else port


class PlatformPath(NamedTuple):
    """Any URI of a project in the conserFAIRy namespace (`UriBuilder.split`): `rest` is `()` for the project, `(local id,)` for
    one of its resources and `("version", version)` for a release (ADR-0025 B2); `segment` is the organisation's, None for
    personal projects (ADR-0026 C4)."""

    segment: str | None
    slug: str
    rest: tuple[str, ...]

    def projects(self) -> Q:
        """The condition for the one project whose namespace this is: slug **and** organisation (none for personal ones)."""
        if self.segment is None:
            return Q(slug=self.slug, organisation__isnull=True)
        return Q(slug=self.slug, organisation__segment=self.segment)

    def is_of(self, project: Project) -> bool:
        return self.slug == project.slug and self.segment == UriBuilder.segment_of(project)


class PlatformUri(NamedTuple):
    """A resource URI in the conserFAIRy namespace: `segment` is the organisation's, None for personal projects (ADR-0026 C4)."""

    segment: str | None
    slug: str
    local_id: str

    def projects(self) -> Q:
        return PlatformPath(self.segment, self.slug, ()).projects()

    def is_of(self, project: Project) -> bool:
        return PlatformPath(self.segment, self.slug, ()).is_of(project)


class UriBuilder:
    """URIs per resource, never per project mode (ADR-0020)."""

    def __init__(self, base_uri: str | None = None):
        self.base_uri = base_uri or settings.BASE_URI
        self._segments: dict[
            str, bool
        ] = {}  # path segment → is an organisation segment (fixed, so cached per instance)

    @staticmethod
    def segment_of(project: Project) -> str | None:
        return project.organisation.segment if project.organisation_id else None

    def is_organisation_segment(self, segment: str) -> bool:
        if segment not in self._segments:
            self._segments[segment] = Organisation.objects.filter(segment=segment).exists()
        return self._segments[segment]

    def platform_path(self, uri: str) -> str | None:
        """The path below `BASE_URI` if `uri` is in the conserFAIRy namespace, else None. Look-alikes count as inside (ADR-0025
        B1: refusing too much is safe, defining twice is not): http or https, host case, a trailing dot, default ports,
        percent-encoding, dot segments and the case of the base path are all normalised."""
        mine, base = _authority(uri), _authority(self.base_uri)
        if mine is None or base is None or mine[1:] != base[1:]:
            return None
        path = posixpath.normpath("/" + unquote(urlsplit(uri).path).lstrip("/"))
        prefix = urlsplit(self.base_uri).path.rstrip("/").lower()
        if path.lower() == prefix:
            return ""
        return path[len(prefix) + 1 :] if path.lower().startswith(prefix + "/") else None

    def is_platform_uri(self, uri: str) -> bool:
        return self.platform_path(uri) is not None

    def parse(self, uri: str) -> PlatformUri | None:
        """`BASE_URI + [segment + "/"] + slug + "/" + local id` → (segment, slug, local id); None for every other URI, also for
        platform URIs of any other shape (project URIs, version IRIs, queries, fragments)."""
        path = self.split(uri)
        return PlatformUri(path.segment, path.slug, path.rest[0]) if path and len(path.rest) == 1 else None

    def split(self, uri: str) -> PlatformPath | None:
        """`BASE_URI + [segment + "/"] + slug + ["/" + …]` → (segment, slug, the rest); None outside the namespace, for the base
        and organisation URIs, queries, fragments and empty segments. Segments and slugs are reserved against each other
        (ADR-0026 C8), so the first path segment alone decides whether an organisation segment comes first."""
        path = self.platform_path(uri)
        parts = urlsplit(uri)
        if not path or parts.query or parts.fragment:
            return None
        segments = path.split("/")
        if not all(segments):
            return None
        segment = segments[0] if self.is_organisation_segment(segments[0]) else None
        names = segments[1:] if segment else segments
        return PlatformPath(segment, names[0], tuple(names[1:])) if names else None

    def organisation_uri(self, segment: str) -> str:
        """Every organisation has a platform URI, also without external identifiers (ADR-0026 C1)."""
        return f"{self.base_uri}{segment}/"

    def conserfairy_namespace(self, project: Project) -> str:
        """`BASE_URI + slug + "/"`, in an organisation `BASE_URI + segment + "/" + slug + "/"` (ADR-0026 C4); never stored."""
        segment = self.segment_of(project)
        return f"{self.organisation_uri(segment) if segment else self.base_uri}{project.slug}/"

    def project_namespace(self, project: Project) -> str:
        """The stored own/original namespace, else the conserFAIRy namespace."""
        return project.namespace or self.conserfairy_namespace(project)

    def project_uri(self, project: Project) -> str:
        """The kept scheme/ontology URI, else the namespace without its trailing `/` or `#`."""
        return project.uri or self.namespace_uri(self.project_namespace(project))

    @staticmethod
    def namespace_uri(namespace: str) -> str:
        """A namespace without its trailing `/` or `#`: the scheme/ontology URI unless one is kept (a namespace ending with `:`
        always keeps one, `ProjectService._require_uri`)."""
        return namespace[:-1] if namespace.endswith(("/", "#")) else namespace

    def is_platform(self, project: Project) -> bool:
        """The project's URI is in the conserFAIRy namespace (minted here, not kept from a file or an own namespace)."""
        return self.is_platform_uri(self.project_uri(project))

    def version_uri(self, release: Release) -> str | None:
        """Platform projects: `…/[<segment>/]<slug>/version/<version>` (computed, ADR-0025 B2); foreign ones: the file's stored
        owl:versionIRI, else None. Slug and version are fixed once released and URL-safe (Q25)."""
        if self.is_platform(release.project):
            return self.conserfairy_version_uri(release)
        return release.version_iri

    def conserfairy_version_uri(self, release: Release) -> str:
        return f"{self.conserfairy_namespace(release.project)}version/{release.version}"

    def cited_version_uri(self, release: Release) -> str:
        """How an export names a release it builds on (`owl:imports`, WP-179 D3): its version IRI, else the conserFAIRy one."""
        return self.version_uri(release) or self.conserfairy_version_uri(release)

    @staticmethod
    def is_own(namespace: str, local_id: str) -> bool:
        """An entry is own when its URI lies in the project's namespace (minted notations, kept URIs inside it), every other
        entry is foreign (ADR-0032 § 2)."""
        return not is_absolute_uri(local_id) or local_id.startswith(namespace)

    def owns(self, project: Project, local_id: str) -> bool:
        """`is_own` against the project's effective namespace: the one rule for writes, exports and the browser (WP-206)."""
        return self.is_own(self.project_namespace(project), local_id)

    def resource_uri(self, resource: Resource) -> str | None:
        if resource.local_id is None:
            return None
        if is_absolute_uri(resource.local_id):
            return resource.local_id
        return self.project_namespace(resource.project) + resource.local_id
