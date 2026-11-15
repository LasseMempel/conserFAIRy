"""SKOS models: Concept (a Resource) and ConceptScheme (stored on the Project, ADR-0011).

Stored fields only; derived properties are declared in the registry, not stored.
"""

from pydantic import BaseModel, ConfigDict, Field, field_validator

from core.schemas.errors import CodedValueError
from core.schemas.fields import HttpUri, LangListMap, LangMap, LongLangMap, Orcid, SafeText, ShortText
from core.schemas.refs import Ref
from core.schemas.registry import PropertyInfo, expand, rdf_field, registry


def one_language_at_least(value: dict[str, str], name: str) -> dict[str, str]:
    if not any(v.strip() for v in value.values()):
        raise CodedValueError("text.one_language", "{name} needs a value in at least one language", {"name": name})
    return value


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
        return one_language_at_least(value, "prefLabel")


def _derived(name: str, curie: str, kind: str = "ref", multi: bool = True) -> PropertyInfo:
    return PropertyInfo(
        name=name, iri=expand(curie), group="skos", kind=kind, lang=False, multi=multi, visible=False, derived=True
    )


class Agent(BaseModel):
    """A creator, contributor or publisher: ORCID iD if known, always a display name (domain model § Project.metadata)."""

    model_config = ConfigDict(extra="forbid")

    orcid: Orcid | None = None
    name: ShortText = Field(min_length=1)


class ConceptScheme(BaseModel):
    """The concept scheme of a vocabulary project. title/description/license are Project columns, the rest Project.metadata."""

    model_config = ConfigDict(extra="forbid")

    title: LangMap = rdf_field("dcterms:title", group="dcterms", lang=True, visible=True, default=...)
    description: LongLangMap | None = rdf_field("dcterms:description", group="dcterms", lang=True, visible=True)
    license: HttpUri | None = rdf_field("dcterms:license", group="dcterms", kind="uri", visible=True)
    creator: list[Agent] | None = rdf_field("dcterms:creator", group="dcterms", kind="agent", multi=True)
    contributor: list[Agent] | None = rdf_field("dcterms:contributor", group="dcterms", kind="agent", multi=True)
    publisher: list[Agent] | None = rdf_field("dcterms:publisher", group="dcterms", kind="agent", multi=True)
    # Keywords per language, as real schemes use them (seed thesaurus; Q26).
    subject: LangListMap | None = rdf_field("dcterms:subject", group="dcterms", lang=True, multi=True)
    seeAlso: list[HttpUri] | None = rdf_field("rdfs:seeAlso", group="rdfs", kind="uri", multi=True)
    comment: LangListMap | None = rdf_field("rdfs:comment", group="rdfs", lang=True, multi=True)

    @field_validator("title")
    @classmethod
    def title_in_one_language_at_least(cls, value: dict[str, str]) -> dict[str, str]:
        return one_language_at_least(value, "title")


CONCEPT = expand("skos:Concept")
CONCEPT_SCHEME = expand("skos:ConceptScheme")
BROADER = expand("skos:broader")

registry.register(
    "skos:Concept",
    Concept,
    hierarchy="broader",
    derived=[
        _derived("narrower", "skos:narrower"),
        _derived("inScheme", "skos:inScheme", multi=False),
        _derived("topConceptOf", "skos:topConceptOf", multi=False),
    ],
)
registry.register(
    "skos:ConceptScheme",
    ConceptScheme,
    project_level=True,
    derived=[
        _derived("hasTopConcept", "skos:hasTopConcept"),
    ],
)
