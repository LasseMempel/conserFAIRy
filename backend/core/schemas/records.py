"""Request/response schemas for records of documentation projects (WP-024). Record `data` is validated by the JSON Schemas
generated from the pinned profile release (ADR-0017), not by a Pydantic model: its fields depend on the profile."""

from datetime import datetime
from typing import Literal

from ninja import Schema
from pydantic import Field


class RecordIn(Schema):
    data: dict
    class_: str | None = Field(
        None, alias="class", max_length=2000, description="Class IRI of the class form (default: the default class)"
    )


class RecordUpdate(Schema):
    data: dict
    updated_at: datetime = Field(
        description="The `updated_at` the client loaded; a newer record answers 409 with `current`"
    )


class Issue(Schema):
    path: str = Field(description="JSON pointer into `data`, or `/<key>` of a linked list")
    level: Literal["warning", "info"]
    code: str
    message: str = Field(description="i18n key")


class LinkedRecord(Schema):
    id: str = Field(description="Address `<word>/<id>`")
    type: str = Field(description="Class IRI of the linked record")
    label: str | None


class RecordOut(Schema):
    id: str = Field(description="Address `<word>/<id>` (WP-148)")
    type: str
    data: dict
    issues: list[Issue]
    label: str | None = Field(description="Value of the profile's label field (WP-024 D5); null when empty")
    created_by: str | None = Field(description="Display name of the creator")
    created_at: datetime
    updated_at: datetime
    linked: dict[str, list[LinkedRecord]] | None = Field(
        None,
        description="Single record reads and writes: per linked list key (e.g. `^P31_has_modified`) the records of this project "
        "whose back reference points here, oldest first (WP-155); null in lists",
    )


class ShaclResult(Schema):
    record: str | None = Field(description="Record id of the focus node, if it belongs to a record")
    pointer: str | None = Field(description="JSON pointer of the field in the record, where it can be mapped")
    severity: Literal["violation", "warning", "info"]
    message: str
    path: str | None = Field(description="Property IRI of the result path")
    focus: str | None = Field(description="IRI of the focus node (blank nodes: null)")


class ShaclReportOut(Schema):
    conforms: bool
    results: list[ShaclResult]
