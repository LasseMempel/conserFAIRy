"""Request/response schemas for records of documentation projects (WP-024). Record `data` is validated by the JSON Schemas
generated from the pinned profile release (ADR-0017), not by a Pydantic model: its fields depend on the profile."""
from datetime import datetime
from typing import Literal

from ninja import Schema
from pydantic import Field


class RecordIn(Schema):
    data: dict


class RecordUpdate(Schema):
    data: dict
    updated_at: datetime = Field(description="The `updated_at` the client loaded; a newer record answers 409 with `current`")


class Issue(Schema):
    path: str = Field(description="JSON pointer into `data`")
    level: Literal["warning", "info"]
    code: str
    message: str = Field(description="i18n key")


class RecordOut(Schema):
    id: str
    type: str
    data: dict
    issues: list[Issue]
    label: str | None = Field(description="Value of the profile's label field (WP-024 D5); null when empty")
    created_by: str | None = Field(description="Display name of the creator")
    created_at: datetime
    updated_at: datetime
