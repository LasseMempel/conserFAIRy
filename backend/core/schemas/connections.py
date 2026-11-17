"""Connections of an entry (WP-140, ADR-0028 § 12): who links to it from the projects the viewer may read."""

from typing import Literal

from ninja import Schema
from pydantic import Field


class ConnectionEntry(Schema):
    project_title: dict[str, str] = Field(description="Title of the linking entry's project (language map)")
    slug: str = Field(description="Slug of the linking entry's project")
    local_id: str = Field(description="Address of the linking record, or local id of the term, class or property")
    label: str = Field(description="Its name (records: from their own project's form, else the address)")
    kind: Literal["record", "term", "class", "property"]


class ConnectionGroup(Schema):
    property: str = Field(description="IRI of the relation")
    inverse: bool = Field(description="The statement runs from this entry to the linking ones (an inverse step `^P`)")
    name: str | None = Field(description="Built-in property name to translate (`sameAs`, `exactMatch`, `subClassOf` …)")
    label: dict[str, str] | None = Field(description="Label of the property in a readable ontology (language map)")
    total: int = Field(description="Linking entries in readable projects; `entries` holds at most 20, newest first")
    entries: list[ConnectionEntry]


class ConnectionsOut(Schema):
    groups: list[ConnectionGroup] = Field(description="At most 10, largest first")
