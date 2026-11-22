"""Notations and URIs (ADR-0002, docs/domain-model.md § Identifiers)."""

import posixpath
import random
import re
from urllib.parse import unquote, urlsplit

from django.conf import settings

from core.models import Project, Release, Resource
from core.services.errors import Conflict, ErrorItem, Invalid

ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
LENGTH = 6
STRICT = re.compile(rf"^[{ALPHABET}]{{{LENGTH}}}$")
# A record as a path parameter: its notation (records are minted through the API only, ADR-0031 § 1).
NOTATION_PATTERN = STRICT.pattern
LEGACY = re.compile(r"^[A-Za-z0-9._~-]{1,100}$")
DEFAULT_PORTS = {"http": 80, "https": 443}


class NotationGenerator:
    MAX_ATTEMPTS = 20

    def __init__(self, rng: random.Random | None = None):
        self.rng = rng or random.SystemRandom()

    def _candidate(self) -> str:
        return "".join(self.rng.choice(ALPHABET) for _ in range(LENGTH))

    def generate(self, project: Project, reserved: set[str] = frozenset()) -> str:
        """A notation unused in `project` (and not in `reserved`, e.g. the rest of an import batch)."""
        for _ in range(self.MAX_ATTEMPTS):
            candidate = self._candidate()
            if candidate in reserved:
                continue
            if not Resource.objects.filter(project=project, local_id=candidate).exists():
                return candidate
        raise Conflict(
            f"Could not find a free notation after {self.MAX_ATTEMPTS} attempts.", code="resource.notation_exhausted"
        )

    def claim(self, project: Project, notation: str | None) -> str:
        """The local id of a resource created through the API, records included (ADR-0031 § 1): the typed notation if valid and
        free, else a generated one."""
        if not notation:
            return self.generate(project)
        self.validate(notation)
        if Resource.objects.filter(project=project, local_id=notation).exists():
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
    return value.startswith(("http://", "https://", "urn:"))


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


class UriBuilder:
    """URIs per resource, never per project mode (ADR-0020)."""

    def __init__(self, base_uri: str | None = None):
        self.base_uri = base_uri or settings.BASE_URI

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

    def parse(self, uri: str) -> tuple[str, str] | None:
        """`BASE_URI + slug + "/" + local id` → (slug, local id); None for every other URI, also for platform URIs of any other
        shape (project URIs, version IRIs, queries, fragments). Organisation segments follow in WP-102."""
        path = self.platform_path(uri)
        parts = urlsplit(uri)
        if not path or parts.query or parts.fragment:
            return None
        segments = path.split("/")
        return (segments[0], segments[1]) if len(segments) == 2 and all(segments) else None

    def organisation_uri(self, segment: str) -> str:
        """Every organisation has a platform URI, also without external identifiers (ADR-0026 C1)."""
        return f"{self.base_uri}{segment}/"

    def conserfairy_namespace(self, project: Project) -> str:
        return f"{self.base_uri}{project.slug}/"

    def project_namespace(self, project: Project) -> str:
        """The stored own/original namespace, else the conserFAIRy namespace."""
        return project.namespace or self.conserfairy_namespace(project)

    def project_uri(self, project: Project) -> str:
        """The kept scheme/ontology URI, else the namespace without its trailing `/` or `#`."""
        if project.uri:
            return project.uri
        namespace = self.project_namespace(project)
        return namespace[:-1] if namespace.endswith(("/", "#")) else namespace

    def is_platform(self, project: Project) -> bool:
        """The project's URI is in the conserFAIRy namespace (minted here, not kept from a file or an own namespace)."""
        return self.is_platform_uri(self.project_uri(project))

    def version_uri(self, release: Release) -> str | None:
        """Platform projects: `…/<slug>/version/<version>` (computed, ADR-0025 B2); foreign ones: the file's stored
        owl:versionIRI, else None. Slug and version are fixed once released and URL-safe (Q25)."""
        if self.is_platform(release.project):
            return f"{self.conserfairy_namespace(release.project)}version/{release.version}"
        return release.version_iri

    def resource_uri(self, resource: Resource) -> str | None:
        if resource.local_id is None:
            return None
        if is_absolute_uri(resource.local_id):
            return resource.local_id
        return self.project_namespace(resource.project) + resource.local_id
