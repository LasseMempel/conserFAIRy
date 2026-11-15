"""Request/response schemas for vocabulary sources and the picker API (WP-018)."""

from ninja import Schema
from pydantic import Field


class SourceOut(Schema):
    id: int
    kind: str
    title: dict[str, str]
    scheme_uri: str | None
    project: str | None = Field(description="Slug of the vocabulary project (internal sources)")
    license: str | None
    published: bool = Field(
        True, description="False for a vocabulary without a release: other projects find none of its concepts"
    )
    capabilities: list[str]


class ConceptRefOut(Schema):
    uri: str
    labels: dict[str, str]
    notation: str | None
    scheme: str
    has_children: bool
    license: str | None = None
