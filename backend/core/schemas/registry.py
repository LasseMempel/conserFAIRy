"""Property registry, introspected from the Pydantic models of built-in types (ADR-0016)."""

from dataclasses import dataclass
from typing import Any

from pydantic import BaseModel, Field

PREFIXES = {
    "skos": "http://www.w3.org/2004/02/skos/core#",
    "dcterms": "http://purl.org/dc/terms/",
    "rdfs": "http://www.w3.org/2000/01/rdf-schema#",
    "owl": "http://www.w3.org/2002/07/owl#",
    "cfy": "https://www.w3id.org/conserfairy/ns/profile#",
    "sh": "http://www.w3.org/ns/shacl#",
    "xsd": "http://www.w3.org/2001/XMLSchema#",
}


def expand(curie_or_iri: str) -> str:
    prefix, _, local = curie_or_iri.partition(":")
    return PREFIXES[prefix] + local if prefix in PREFIXES and not local.startswith("//") else curie_or_iri


def compact(iri: str) -> str:
    for prefix, base in PREFIXES.items():
        if iri.startswith(base):
            return f"{prefix}:{iri[len(base) :]}"
    return iri


def rdf_field(
    curie: str,
    *,
    group: str,
    kind: str = "literal",
    lang: bool = False,
    multi: bool = False,
    visible: bool = False,
    default: Any = None,
) -> Any:
    """Declare a model field together with its RDF/registry metadata.

    kind: "literal" | "uri" (web link) | "ref" (link to another resource, tracked in ResourceLink)
          | "agent" (`{orcid?, name}`, ADR-0011).
    """
    meta = {"iri": expand(curie), "group": group, "kind": kind, "lang": lang, "multi": multi, "visible": visible}
    return Field(default=default, json_schema_extra={"rdf": meta})


@dataclass(frozen=True)
class PropertyInfo:
    name: str
    iri: str
    group: str
    kind: str
    lang: bool
    multi: bool
    visible: bool
    derived: bool = False

    @property
    def csv_header(self) -> str:
        """ADR-0007: local name, with `@{lang}` for language-tagged properties."""
        return f"{self.name}@{{lang}}" if self.lang else self.name


class PropertyRegistry:
    def __init__(self) -> None:
        self._models: dict[str, type[BaseModel]] = {}
        self._derived: dict[str, list[PropertyInfo]] = {}
        self._project_level: set[str] = set()
        self._hierarchy: dict[str, str] = {}

    def register(
        self,
        type_curie: str,
        model: type[BaseModel],
        derived: list[PropertyInfo] = (),
        project_level: bool = False,
        hierarchy: str | None = None,
    ) -> None:
        """project_level: the data is stored on the Project row (ConceptScheme, ADR-0011), never as a Resource.
        hierarchy: the field that links to parents (`broader`, `subClassOf`); kept acyclic by ResourceService."""
        self._models[expand(type_curie)] = model
        self._derived[expand(type_curie)] = list(derived)
        if project_level:
            self._project_level.add(expand(type_curie))
        if hierarchy:
            self._hierarchy[expand(type_curie)] = hierarchy

    def resource_model_for(self, type_iri: str) -> type[BaseModel]:
        """Like model_for, but only for types stored as Resource rows."""
        if expand(type_iri) in self._project_level:
            raise KeyError(f"{type_iri!r} is stored on the project, not as a resource")
        return self.model_for(type_iri)

    def model_for(self, type_iri: str) -> type[BaseModel]:
        try:
            return self._models[expand(type_iri)]
        except KeyError:
            raise KeyError(f"unknown resource type {type_iri!r}") from None

    def types(self) -> list[str]:
        return list(self._models)

    def properties(self, type_iri: str) -> list[PropertyInfo]:
        model = self.model_for(type_iri)
        stored = [
            PropertyInfo(name=name, **(field.json_schema_extra or {})["rdf"])
            for name, field in model.model_fields.items()
        ]
        return stored + self._derived[expand(type_iri)]

    def hierarchy_property(self, type_iri: str) -> PropertyInfo | None:
        name = self._hierarchy.get(expand(type_iri))
        return next((p for p in self.properties(type_iri) if p.name == name), None) if name else None

    def label_property(self, type_iri: str) -> str:
        """The display label field of a type: `prefLabel` (SKOS) or `label` (RDFS/OWL)."""
        fields = self.model_for(type_iri).model_fields
        return next(name for name in ("prefLabel", "label") if name in fields)

    def ref_properties(self, type_iri: str) -> list[PropertyInfo]:
        return [p for p in self.properties(type_iri) if p.kind == "ref" and not p.derived]


registry = PropertyRegistry()
