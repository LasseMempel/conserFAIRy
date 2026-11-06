"""Property registry, introspected from the Pydantic models of built-in types (ADR-0016)."""
from dataclasses import dataclass
from typing import Any

from pydantic import BaseModel, Field

PREFIXES = {
    "skos": "http://www.w3.org/2004/02/skos/core#",
    "dcterms": "http://purl.org/dc/terms/",
    "rdfs": "http://www.w3.org/2000/01/rdf-schema#",
    "owl": "http://www.w3.org/2002/07/owl#",
}


def expand(curie_or_iri: str) -> str:
    prefix, _, local = curie_or_iri.partition(":")
    return PREFIXES[prefix] + local if prefix in PREFIXES and not local.startswith("//") else curie_or_iri


def compact(iri: str) -> str:
    for prefix, base in PREFIXES.items():
        if iri.startswith(base):
            return f"{prefix}:{iri[len(base):]}"
    return iri


def rdf_field(curie: str, *, group: str, kind: str = "literal", lang: bool = False, multi: bool = False,
              visible: bool = False, default: Any = None) -> Any:
    """Declare a model field together with its RDF/registry metadata.

    kind: "literal" | "uri" (web link) | "ref" (link to another resource, tracked in ResourceLink).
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

    def register(self, type_curie: str, model: type[BaseModel], derived: list[PropertyInfo] = ()) -> None:
        self._models[expand(type_curie)] = model
        self._derived[expand(type_curie)] = list(derived)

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

    def ref_properties(self, type_iri: str) -> list[PropertyInfo]:
        return [p for p in self.properties(type_iri) if p.kind == "ref" and not p.derived]


registry = PropertyRegistry()
