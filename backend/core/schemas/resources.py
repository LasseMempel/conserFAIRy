"""Request/response schemas for resources and the registry."""
from datetime import datetime

from ninja import Schema
from pydantic import Field

from core.schemas.fields import LocalId


class ResourceCreate(Schema):
    type: str = Field(max_length=500, examples=["skos:Concept"])
    local_id: LocalId
    data: dict


class ResourceUpdate(Schema):
    data: dict


class DeprecateIn(Schema):
    replaced_by: LocalId | None = None


class ResourceOut(Schema):
    local_id: str | None
    type: str
    status: str
    data: dict
    replaced_by: str | None = None
    created_at: datetime
    updated_at: datetime


class TreeNode(Schema):
    local_id: str
    label: str | None
    parent: str | None


class PropertyOut(Schema):
    name: str
    iri: str
    group: str
    kind: str
    lang: bool
    multi: bool
    visible: bool
    derived: bool
    csv_header: str
