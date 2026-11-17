"""Request/response schemas for resources and the registry."""

from datetime import datetime
from typing import Literal

from ninja import Schema
from pydantic import Field

from core.schemas.fields import LocalId
from core.schemas.refs import Ref


class ResourceCreate(Schema):
    type: str = Field(max_length=500, examples=["skos:Concept"])
    local_id: LocalId | None = Field(None, description="Native projects: proposed notation (generated if empty)")
    data: dict


class ResourceUpdate(Schema):
    local_id: LocalId | None = Field(None, description="Must equal the current local_id; changing it returns 409")
    type: str | None = Field(
        None,
        max_length=500,
        examples=["owl:ObjectProperty"],
        description="Only between owl:DatatypeProperty and owl:ObjectProperty, while the property is in no "
        "release; other changes answer 409 (`resource.type_fixed`, `resource.type_released`)",
    )
    data: dict
    updated_at: datetime = Field(
        description="The `updated_at` the client read; a newer resource answers 409 with `current`"
    )


class DeprecateIn(Schema):
    replaced_by: Ref | None = Field(None, description='{"ref": local_id} in this project, or {"uri": …} anywhere else')
    updated_at: datetime = Field(
        description="The `updated_at` the client read; a newer resource answers 409 with `current`"
    )


class ResourceOut(Schema):
    local_id: str | None
    uri: str | None
    type: str
    status: str
    data: dict
    replaced_by: Ref | None = None
    created_at: datetime
    updated_at: datetime
    inverse: Ref | None = Field(
        None,
        description="Properties, single entry only: the reverse side, stored here or on the other "
        "property (`inverseOf`, ADR-0029 § 6)",
    )


class TreeNode(Schema):
    local_id: str
    label: str | None
    parent: str | None = Field(description="Parent local_id; null for roots and for parents outside the project")
    status: str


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


class OntologyCheckItem(Schema):
    local_id: str
    code: Literal["ontology.no_crm_superclass", "ontology.no_crm_superproperty", "ontology.term_property_unaligned"]


class OntologyChecksOut(Schema):
    active: bool = Field(description="The ontology builds on CIDOC CRM (ADR-0029 § 2); without it `items` is empty")
    items: list[OntologyCheckItem] = Field(description="Hints, never errors: at most one per own class or property")
