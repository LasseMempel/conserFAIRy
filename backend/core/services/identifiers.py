"""Notations and URIs (ADR-0002, docs/domain-model.md § Identifiers)."""
import random
import re

from django.conf import settings

from core.models import Project, Release, Resource
from core.services.errors import Conflict, Invalid

ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
LENGTH = 6
STRICT = re.compile(rf"^[{ALPHABET}]{{{LENGTH}}}$")
LEGACY = re.compile(r"^[A-Za-z0-9._~-]{1,100}$")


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
        raise Conflict(f"Could not find a free notation after {self.MAX_ATTEMPTS} attempts.")

    @staticmethod
    def validate(notation: str, allow_legacy: bool = False) -> str:
        if STRICT.fullmatch(notation) or (allow_legacy and LEGACY.fullmatch(notation)):
            return notation
        rule = f"{LENGTH} characters from {ALPHABET}"
        raise Invalid("Invalid notation.", [f"notation: {notation!r} must be {rule}"])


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


class UriBuilder:
    """URIs per resource, never per project mode (ADR-0020)."""

    def __init__(self, base_uri: str | None = None):
        self.base_uri = base_uri or settings.BASE_URI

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
        return self.project_uri(project).startswith(self.base_uri)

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
