"""OWL models (WP-015, ADR-0014, ADR-0016): classes and properties (Resources) and the ontology header (stored on the Project).

Stored fields only. References to elements outside the file (e.g. `crm:E54_Dimension`) are `{"uri": …}`.
"""

from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, field_validator

from core.schemas.fields import HttpUri, LangListMap, LangMap, LongLangMap, SafeText
from core.schemas.refs import Ref
from core.schemas.registry import expand, rdf_field, registry
from core.schemas.skos import Agent, one_language_at_least

MAX_UNION = 50  # classes per domain or range list
ClassList = Annotated[list[Ref], Field(max_length=MAX_UNION)]


class _Element(BaseModel):
    model_config = ConfigDict(extra="forbid")

    label: LangMap | None = rdf_field("rdfs:label", group="rdfs", lang=True, visible=True)
    comment: LangListMap | None = rdf_field("rdfs:comment", group="rdfs", lang=True, multi=True)
    definition: LongLangMap | None = rdf_field("skos:definition", group="skos", lang=True, visible=True)
    seeAlso: list[HttpUri] | None = rdf_field("rdfs:seeAlso", group="rdfs", kind="uri", multi=True)


class OwlClass(_Element):
    subClassOf: list[Ref] | None = rdf_field("rdfs:subClassOf", group="rdfs", kind="ref", multi=True, visible=True)
    # "Same as" (ADR-0028 § 12): named classes only; class expressions stay ignored axioms.
    equivalentClass: list[Ref] | None = rdf_field(
        "owl:equivalentClass", group="owl", kind="ref", multi=True, visible=True
    )


class OwlProperty(_Element):
    """Object and datatype properties share one model; the type tells them apart."""

    subPropertyOf: list[Ref] | None = rdf_field(
        "rdfs:subPropertyOf", group="rdfs", kind="ref", multi=True, visible=True
    )
    # Union meaning (ADR-0029 § 5): "applies to A or B"; exported as owl:unionOf when two or more.
    domain: ClassList | None = rdf_field("rdfs:domain", group="rdfs", kind="ref", multi=True, visible=True)
    range: ClassList | None = rdf_field("rdfs:range", group="rdfs", kind="ref", multi=True, visible=True)
    # Stored once (ADR-0029 § 6): the other property reads its reverse side from this link (`GraphService.inverse_of`).
    inverseOf: Ref | None = rdf_field("owl:inverseOf", group="owl", kind="ref", visible=True)
    equivalentProperty: list[Ref] | None = rdf_field(
        "owl:equivalentProperty", group="owl", kind="ref", multi=True, visible=True
    )


class OntologyHeader(BaseModel):
    """The `owl:Ontology` of an ontology project. title/description/license are Project columns, the rest Project.metadata."""

    model_config = ConfigDict(extra="forbid")

    title: LangMap = rdf_field("dcterms:title", group="dcterms", lang=True, visible=True, default=...)
    description: LongLangMap | None = rdf_field("dcterms:description", group="dcterms", lang=True, visible=True)
    license: HttpUri | None = rdf_field("dcterms:license", group="dcterms", kind="uri", visible=True)
    creator: list[Agent] | None = rdf_field("dcterms:creator", group="dcterms", kind="agent", multi=True)
    contributor: list[Agent] | None = rdf_field("dcterms:contributor", group="dcterms", kind="agent", multi=True)
    publisher: list[Agent] | None = rdf_field("dcterms:publisher", group="dcterms", kind="agent", multi=True)
    seeAlso: list[HttpUri] | None = rdf_field("rdfs:seeAlso", group="rdfs", kind="uri", multi=True)
    comment: LangListMap | None = rdf_field("rdfs:comment", group="rdfs", lang=True, multi=True)
    # Only a prose owl:versionInfo whose release version came from owl:versionIRI (ADR-0029 § 1, WP-120 D3).
    versionInfo: SafeText | None = rdf_field("owl:versionInfo", group="owl")

    @field_validator("title")
    @classmethod
    def title_in_one_language_at_least(cls, value: dict[str, str]) -> dict[str, str]:
        return one_language_at_least(value, "title")


OWL_CLASS = expand("owl:Class")
OBJECT_PROPERTY = expand("owl:ObjectProperty")
DATATYPE_PROPERTY = expand("owl:DatatypeProperty")
ONTOLOGY = expand("owl:Ontology")
SUB_CLASS_OF = expand("rdfs:subClassOf")
SUB_PROPERTY_OF = expand("rdfs:subPropertyOf")
INVERSE_OF = expand("owl:inverseOf")

registry.register("owl:Class", OwlClass, hierarchy="subClassOf")
registry.register("owl:ObjectProperty", OwlProperty, hierarchy="subPropertyOf")
registry.register("owl:DatatypeProperty", OwlProperty, hierarchy="subPropertyOf")
registry.register("owl:Ontology", OntologyHeader, project_level=True)
