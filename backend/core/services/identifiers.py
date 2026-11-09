"""Notations and URIs (ADR-0002, docs/domain-model.md § Identifiers)."""
import random
import re

from django.conf import settings

from core.models import Project, Resource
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


class UriBuilder:
    def __init__(self, base_uri: str | None = None):
        self.base_uri = base_uri or settings.BASE_URI

    def project_namespace(self, project: Project) -> str | None:
        if project.origin == Project.Origin.UPLOADED:
            return None
        return f"{self.base_uri}{project.slug}/"

    def resource_uri(self, resource: Resource) -> str | None:
        """Uploaded/imported resources keep their original URI; native ones live in the project namespace."""
        if resource.local_id is None:
            return None
        namespace = self.project_namespace(resource.project)
        return resource.local_id if namespace is None else namespace + resource.local_id
