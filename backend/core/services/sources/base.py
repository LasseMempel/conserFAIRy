"""Adapter interface of vocabulary sources (ADR-0008). One class per source kind; backend only."""

from abc import ABC, abstractmethod
from dataclasses import asdict, dataclass

from core.models import VocabularySource


@dataclass(frozen=True)
class ConceptRef:
    """A concept as every adapter returns it (domain model § Vocabulary sources)."""

    uri: str
    labels: dict[str, str]
    notation: str | None
    scheme: str
    has_children: bool
    license: str | None = None

    def as_dict(self) -> dict:
        return asdict(self)


class VocabularyAdapter(ABC):
    """Read access to one source. Every method returns ConceptRefs; unknown URIs raise NotFound."""

    capabilities: frozenset[str] = frozenset()  # e.g. "branch_search", "fuzzy"

    def __init__(self, source: VocabularySource):
        self.source = source

    @abstractmethod
    def search(self, q: str, roots: list[str], lang: str, limit: int) -> list[ConceptRef]:
        """Concepts whose labels match `q`, best first; with `roots` only the roots and their descendants."""

    @abstractmethod
    def roots(self, lang: str) -> list[ConceptRef]:
        """Top concepts."""

    @abstractmethod
    def children(self, uri: str, lang: str) -> list[ConceptRef]:
        """Direct narrower concepts."""

    @abstractmethod
    def ancestors(self, uri: str) -> list[ConceptRef]:
        """The path from a top concept down to the parent of `uri`."""

    @abstractmethod
    def get(self, uri: str) -> ConceptRef:
        """One concept."""
