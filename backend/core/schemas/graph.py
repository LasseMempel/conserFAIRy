"""The neighbourhood of one entry (WP-042) or a whole project (WP-234): its linked entries and addresses, as nodes and lines."""

from typing import Literal

from ninja import Schema
from pydantic import Field


class GraphNode(Schema):
    id: str = Field(description="Local id of an entry of this project, else the URI")
    name: str | None = Field(description="Its name (records: from their project's form); none for an address")
    kind: Literal["record", "term", "class", "property", "address"] = Field(
        description="`address`: on the web or in a project the viewer cannot read"
    )
    outside: bool = Field(description="Not an entry of this project (never expanded)")
    slug: str | None = Field(description="Project of a readable outer entry (to link its page)")
    local_id: str | None = Field(description="Local id of a readable outer entry in its project")


class GraphLine(Schema):
    source: str = Field(description="Node id of the subject")
    target: str = Field(description="Node id of the object")
    property: str = Field(description="IRI of the relation")
    inverse: bool = Field(description="Stored as an inverse step `^P` on the target's side")
    name: str | None = Field(description="Built-in property name to translate (`sameAs`, `broader`, `subClassOf` …)")
    label: dict[str, str] | None = Field(description="Label of the property in a readable ontology (language map)")


class GraphOut(Schema):
    start: str | None = Field(
        description="Node id of the entry the graph is drawn around; none for a whole project; with `too_large` the entry to "
        "start on instead (the most connected one)"
    )
    nodes: list[GraphNode] = Field(description="Nearest first, at most 500")
    lines: list[GraphLine]
    truncated: bool = Field(description="More nodes were found than the cap allows")
    too_large: bool = Field(
        description="A whole project above the cap: not drawn (no cut picture), `nodes` holds only the `start` to begin with"
    )
