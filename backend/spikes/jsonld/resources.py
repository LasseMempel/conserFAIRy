"""WP-214 task 3 (spike, prototype D1 (a)): vocabulary and ontology entries as fixed-form JSON-LD.

One context per registry type (ADR-0016): a term per stored field, language fields as language maps, `ref` fields as `{ref}` /
`{uri}` (aliases of `@id`, `ref` resolved against the project namespace), web links coerced to IRIs. Format changes of the
strict variant: the untagged language `und` becomes `@none`; an agent is `{"uri": <ORCID>}` or its name as plain text; two or
more classes in `domain`/`range` are one `{"type": "owl:Class", "unionOf": {"@list": […]}}` (ADR-0029 § 5); a deprecated entry
carries `deprecated` and `isReplacedBy` (today the row's `status` and `replaced_by` columns). Derived properties (ADR-0011) are
never stored, so the expansion lacks them: the export still adds them.
"""

from rdflib.namespace import DCTERMS, OWL, RDFS

from core.schemas.registry import registry
from core.services.exporters.resources import ORCID
from core.services.releases import ReleaseService

CLASS_LISTS = ("domain", "range")
BASE_TERMS = {
    "uri": "@id",
    "ref": "@id",
    "type": "@type",
    "deprecated": {"@id": str(OWL.deprecated)},
    "isReplacedBy": {"@id": str(DCTERMS.isReplacedBy)},
    "unionOf": {"@id": str(OWL.unionOf)},
}


class ResourceContext:
    def __init__(self, type_iri: str, namespace: str):
        self.type_iri, self.namespace = type_iri, namespace

    def build(self) -> dict:
        terms = {}
        for prop in registry.properties(self.type_iri):
            if prop.derived:
                continue
            term = {"@id": prop.iri}
            if prop.lang:
                term["@container"] = "@language"
            elif prop.kind == "uri":
                term["@type"] = "@id"
            terms[prop.name] = term
        return {"@version": 1.1, "@base": self.namespace, **BASE_TERMS, **terms}


class ResourceConverter:
    """A stored row (`local_id`, `type`, `status`, `replaced_by`, `data`) → its fixed-form document."""

    def __init__(self, namespace: str):
        self.namespace = namespace

    def convert(self, row: dict) -> dict:
        doc = {"uri": ReleaseService.uri_in(self.namespace, row["local_id"]), "type": row["type"]}
        props = {p.name: p for p in registry.properties(row["type"]) if not p.derived}
        for name, value in (row.get("data") or {}).items():
            prop = props.get(name)
            if prop is None or value is None:
                continue
            doc[name] = self._value(prop, value)
        if row.get("status") == "deprecated":
            doc["deprecated"] = True
            if isinstance(row.get("replaced_by"), dict):
                doc["isReplacedBy"] = row["replaced_by"]
        return doc

    def _value(self, prop, value):
        if prop.lang and isinstance(value, dict):
            return {("@none" if lang == "und" else lang): text for lang, text in value.items()}
        if prop.name in CLASS_LISTS and str(RDFS) in prop.iri and isinstance(value, list) and len(value) > 1:
            return {"type": str(OWL.Class), "unionOf": {"@list": value}}
        if prop.kind == "agent":
            return [_agent(v) for v in value] if isinstance(value, list) else _agent(value)
        return value


def _agent(value):
    if not isinstance(value, dict):
        return value
    return {"uri": ORCID + value["orcid"]} if value.get("orcid") else str(value.get("name", ""))
