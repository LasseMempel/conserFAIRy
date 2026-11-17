"""Checks of an ontology that builds on CIDOC CRM (WP-144, ADR-0029 § 2, § 7 as amended 2026-11-17): hints, never blocks.

Active only when a built-on release (not the ontology itself) is CRM, by its ontology IRI (frozen imports keep URIs, so their
namespace is not stored); the chain is the project's live state (`ReleaseChain.live`), so imports the user cannot read are left
out. Per own class or property, at most one code:
- `ontology.no_crm_superclass`: no superclass, transitively across the chain, is a class of CRM or one of its extensions;
- `ontology.no_crm_superproperty`: no superproperty is a property of CRM or one of its extensions;
- `ontology.term_property_unaligned`: its value is a term class (ADR-0029 § 4), but none of its CRM superproperties has a term
  class as value (`P2_has_type` → `E55_Type`, `P45_consists_of` → `E57_Material` … are fine; `P3_has_note` is not).
Deprecated elements and the read-only copies of a reused ontology are skipped. One chain build per request, no per-element queries.
"""

from functools import cached_property

from core.models import Project
from core.schemas.owl import DATATYPE_PROPERTY, OBJECT_PROPERTY, OWL_CLASS
from core.services.identifiers import is_absolute_uri
from core.services.naming_properties import CRM
from core.services.property_candidates import PropertyCandidates
from core.services.release_chain import ReleaseChain
from core.services.releases import ReleaseService

NO_SUPERCLASS = "ontology.no_crm_superclass"
NO_SUPERPROPERTY = "ontology.no_crm_superproperty"
TERM_UNALIGNED = "ontology.term_property_unaligned"
CRM_FAMILY = (
    "http://www.cidoc-crm.org/"  # CRM and its extensions (CRMsci, CRMdig …) count as aligned (human, 2026-11-17)
)
PROPERTY_TYPES = (OBJECT_PROPERTY, DATATYPE_PROPERTY)


class OntologyChecks:
    def __init__(self, project: Project, user=None):
        self.project, self.user = project, user

    @cached_property
    def chain(self) -> ReleaseChain:
        """Built only for an ontology: the live snapshot of any other project would be read for nothing."""
        return ReleaseChain.live(self.project, self.user)

    @cached_property
    def candidates(self) -> PropertyCandidates:
        return PropertyCandidates(self.chain.own, self.user, chain=self.chain)

    @cached_property
    def active(self) -> bool:
        if self.project.kind != Project.Kind.ONTOLOGY or self._is_crm(self.chain.own):
            return False
        return any(self._is_crm(release) for release in self.chain.releases[1:])

    @staticmethod
    def _is_crm(release) -> bool:
        uri = (release.snapshot.get("project") or {}).get("uri") or ""
        return uri.rstrip("/") + "/" == CRM

    def items(self) -> list[dict]:
        """`[{local_id, code}]` in local id order; empty when not active."""
        if not self.active:
            return []
        found = []
        for uri, row in sorted(ReleaseService.resources_by_uri(self.chain.own).items(), key=lambda i: i[1]["local_id"]):
            code = self.code(uri, row) if not self._skipped(row) else None
            if code:
                found.append({"local_id": row["local_id"], "code": code})
        return found

    def _skipped(self, row: dict) -> bool:
        reused = self.project.origin == Project.Origin.REUSED and is_absolute_uri(row["local_id"])
        return reused or row.get("status") == "deprecated"

    def code(self, uri: str, row: dict) -> str | None:
        if row["type"] == OWL_CLASS:
            return None if self._in_crm(self.candidates.superclasses(uri)) else NO_SUPERCLASS
        if row["type"] not in PROPERTY_TYPES:
            return None
        parents = [p for p in self.chain.ancestors(uri, "subPropertyOf") if p.startswith(CRM_FAMILY)]
        if not parents:
            return NO_SUPERPROPERTY
        if self._has_term_value(uri) and not any(self._has_term_value(parent) for parent in parents):
            return TERM_UNALIGNED
        return None

    @staticmethod
    def _in_crm(uris: list[str]) -> bool:
        return any(uri.startswith(CRM_FAMILY) for uri in uris)

    def _has_term_value(self, property_uri: str) -> bool:
        return any(self.candidates.is_term(value) for value in self.chain.refs(property_uri, "range"))
