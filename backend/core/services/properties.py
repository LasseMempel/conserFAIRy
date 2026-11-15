"""Rules between a property and its inverse partner (WP-150, ADR-0029 § 6; Q111, Q112).

A value (`owl:DatatypeProperty`) has no reverse name and no class of this data model as its value. The two properties of an inverse
pair follow each other: "applies to" of one is "value" of the other. Imports are not checked (files keep what they state).
"""

from core.models import Resource
from core.schemas.owl import DATATYPE_PROPERTY, OBJECT_PROPERTY
from core.services.errors import ErrorItem, Invalid
from core.services.graph import GraphService

LISTS = ("domain", "range")


class PropertyRules:
    def __init__(self, service):
        self.service = service  # the ResourceService of the project (validation, links, foreign elements)

    @staticmethod
    def clean(type_iri: str, data: dict, old_type: str | None = None) -> dict:
        """`data` checked for its type; a relation that becomes a value leaves its pair (its `inverseOf` goes, D2)."""
        if type_iri != DATATYPE_PROPERTY:
            return data
        if old_type == OBJECT_PROPERTY:
            data = {key: value for key, value in data.items() if key != "inverseOf"}
        errors = []
        if "inverseOf" in data:
            errors.append(ErrorItem("inverseOf: a value has no reverse name", "resource.value_inverse"))
        if any("ref" in entry for entry in data.get("range") or []):
            errors.append(
                ErrorItem("range: a value cannot be a class of this data model", "resource.value_class_range")
            )
        if errors:
            raise Invalid("Invalid resource data.", errors, code="resource.invalid")
        return data

    def follow(self, resource: Resource, before: dict, old_type: str) -> None:
        """After `resource` was written: partners of the same project follow its lists, or lose their `inverseOf` pointing here
        when it became a value. Partners outside the project, reused elements and values are never written."""
        left = resource.type == DATATYPE_PROPERTY and old_type == OBJECT_PROPERTY
        moved = resource.type == OBJECT_PROPERTY and any(before.get(key) != resource.data.get(key) for key in LISTS)
        if not (left or moved):
            return
        for partner in GraphService.inverse_partners(resource).select_for_update().order_by("pk"):
            if partner.type != OBJECT_PROPERTY or self.service._foreign(partner.local_id):
                continue
            if left:
                data = {key: value for key, value in partner.data.items() if key != "inverseOf"}
            else:
                swapped = {"domain": resource.data.get("range"), "range": resource.data.get("domain")}
                data = {key: value for key, value in partner.data.items() if key not in LISTS}
                data |= {key: value for key, value in swapped.items() if value}
            if data != partner.data:
                self._write(partner, data)

    def _write(self, partner: Resource, data: dict) -> None:
        clean = self.service.validate(partner.type, data)
        self.service._write_links(partner, clean)
        partner.data = clean
        partner.save(update_fields=["data", "updated_at"])
