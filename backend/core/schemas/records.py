"""Request/response schemas for records of documentation projects (WP-024). Record `data` is validated by the JSON Schemas
generated from the pinned profile release (ADR-0017), not by a Pydantic model: its fields depend on the profile."""

from datetime import datetime
from typing import Literal

from ninja import Schema
from pydantic import Field


class RecordIn(Schema):
    data: dict
    notation: str | None = Field(
        None, max_length=100, description="The record's notation (ADR-0031 § 1); empty: a generated one"
    )
    class_: str | None = Field(
        None,
        alias="class",
        max_length=2000,
        description="Class IRI of the class form (required; missing or unknown: 422 `record.class_unknown`)",
    )


class RecordUpdate(Schema):
    data: dict
    updated_at: datetime = Field(
        description="The `updated_at` the client loaded; a newer record answers 409 with `current`"
    )


class Issue(Schema):
    path: str = Field(description="JSON pointer into `data`, or `/<key>` of a linked list")
    level: Literal["violation", "warning"]
    code: str
    message: str = Field(description="i18n key")


class LinkedRecord(Schema):
    id: str = Field(description="Notation of the linked record")
    type: str = Field(description="Class IRI of the linked record")
    label: str | None


class RecordOut(Schema):
    id: str = Field(description="Notation of the record, fixed when first saved (ADR-0031)")
    type: str
    data: dict
    issues: list[Issue]
    label: str | None = Field(
        description="Name of the record: its name field, else class label, notation and up to two key values (WP-139); "
        "null only for a record without a class form"
    )
    status: Literal["active", "deprecated"] = Field(
        description="`deprecated`: no longer in use, maybe replaced (ADR-0031 § 4)"
    )
    replaced_by: dict | None = Field(
        None, description="The record that replaces this one: `{ref}` (notation in this project) or `{uri}`"
    )
    created_by: str | None = Field(description="Display name of the creator")
    created_at: datetime
    updated_at: datetime
    linked: dict[str, list[LinkedRecord]] | None = Field(
        None,
        description="Single record reads and writes: per linked list key (e.g. `^P31_has_modified`) the records of this project "
        "whose back reference points here, oldest first (WP-155); null in lists",
    )


class RecordHit(Schema):
    uri: str = Field(description="Address of the record; stored as `{uri, label}` when picked from another project")
    label: str = Field(description="Name of the record (name field, else class and key values)")
    project_title: dict[str, str]
    class_label: dict[str, str]


class RecordSearchGroup(Schema):
    group: Literal["project", "readable", "organisation", "public"] = Field(
        description="`project`: the given project; `readable`: documentation projects the user is a member of; "
        "`organisation`: readable projects of the user's organisations; `public`: other public documentation projects"
    )
    hits: list[RecordHit] = Field(description="At most 20, newest projects first (WP-139 D1)")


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
