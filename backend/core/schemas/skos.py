"""SKOS concept model (stored fields only; derived properties per ADR-0011 are declared, not stored)."""
from pydantic import BaseModel, ConfigDict, field_validator

from core.schemas.fields import HttpUri, LangListMap, LangMap, LongLangMap, SafeText
from core.schemas.refs import Ref
from core.schemas.registry import PropertyInfo, expand, rdf_field, registry


class Concept(BaseModel):
    model_config = ConfigDict(extra="forbid")

    prefLabel: LangMap = rdf_field("skos:prefLabel", group="skos", lang=True, visible=True, default=...)
    altLabel: LangListMap | None = rdf_field("skos:altLabel", group="skos", lang=True, multi=True)
    hiddenLabel: LangListMap | None = rdf_field("skos:hiddenLabel", group="skos", lang=True, multi=True)
    notation: SafeText | None = rdf_field("skos:notation", group="skos", visible=True)
    definition: LongLangMap | None = rdf_field("skos:definition", group="skos", lang=True, visible=True)
    scopeNote: LangListMap | None = rdf_field("skos:scopeNote", group="skos", lang=True, multi=True)
    note: LangListMap | None = rdf_field("skos:note", group="skos", lang=True, multi=True)
    example: LangListMap | None = rdf_field("skos:example", group="skos", lang=True, multi=True)
    historyNote: LangListMap | None = rdf_field("skos:historyNote", group="skos", lang=True, multi=True)
    editorialNote: LangListMap | None = rdf_field("skos:editorialNote", group="skos", lang=True, multi=True)
    changeNote: LangListMap | None = rdf_field("skos:changeNote", group="skos", lang=True, multi=True)
    broader: Ref | None = rdf_field("skos:broader", group="skos", kind="ref", visible=True)
    related: list[Ref] | None = rdf_field("skos:related", group="skos", kind="ref", multi=True)
    exactMatch: list[Ref] | None = rdf_field("skos:exactMatch", group="skos", kind="ref", multi=True)
    closeMatch: list[Ref] | None = rdf_field("skos:closeMatch", group="skos", kind="ref", multi=True)
    broadMatch: list[Ref] | None = rdf_field("skos:broadMatch", group="skos", kind="ref", multi=True)
    narrowMatch: list[Ref] | None = rdf_field("skos:narrowMatch", group="skos", kind="ref", multi=True)
    relatedMatch: list[Ref] | None = rdf_field("skos:relatedMatch", group="skos", kind="ref", multi=True)
    creator: list[SafeText] | None = rdf_field("dcterms:creator", group="dcterms", multi=True)
    contributor: list[SafeText] | None = rdf_field("dcterms:contributor", group="dcterms", multi=True)
    source: list[SafeText] | None = rdf_field("dcterms:source", group="dcterms", multi=True)
    seeAlso: list[HttpUri] | None = rdf_field("rdfs:seeAlso", group="rdfs", kind="uri", multi=True)

    @field_validator("prefLabel")
    @classmethod
    def label_in_one_language_at_least(cls, value: dict[str, str]) -> dict[str, str]:
        if not any(v.strip() for v in value.values()):
            raise ValueError("prefLabel needs a value in at least one language")
        return value


def _derived(name: str, curie: str, kind: str = "ref", multi: bool = True) -> PropertyInfo:
    return PropertyInfo(name=name, iri=expand(curie), group="skos", kind=kind, lang=False, multi=multi,
                        visible=False, derived=True)


CONCEPT = expand("skos:Concept")
BROADER = expand("skos:broader")

registry.register("skos:Concept", Concept, derived=[
    _derived("narrower", "skos:narrower"),
    _derived("inScheme", "skos:inScheme", multi=False),
    _derived("topConceptOf", "skos:topConceptOf", multi=False),
])
