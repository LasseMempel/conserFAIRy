# ADR-0016: Pydantic models are the single source of the property registry

Status: accepted (2026-11-06; `ConceptScheme` model added 2026-11-09); resolves the "registry vs. Pydantic models" question of ADR-0012

## Context
ADR-0012 asks for one registry of concept properties (IRI, namespace group, datatype, language-tagged, multi-valued, derived, default visibility,
CSV header) that drives the table, forms, CSV and RDF. ADR-0001 asks for a Pydantic model per `Resource.type`. Two hand-maintained lists drift.

## Options
- A. Hand-written Pydantic models plus a separate registry module — two lists; rejected.
- B. Registry as data (dict/YAML), Pydantic models generated with `create_model` — no static types, hard for agents and IDEs; rejected.
- C. **Pydantic models are the source**; per-field metadata sits in the field definition; the registry is read from the models.

## Decision (C)
- Built-in resource types (`skos:Concept`, `owl:Class`, `owl:ObjectProperty`, `owl:DatatypeProperty`) and the project-level types
  (`skos:ConceptScheme`, `owl:Ontology` header) have one Pydantic
  model each in `backend/core/schemas/`. Each field declares its metadata once via a helper:
  `prefLabel: LangMap = rdf_field("skos:prefLabel", group="skos", lang=True, multi=False, visible=True)`.
- `core/schemas/registry.py: PropertyRegistry` builds the registry by introspecting the models (`model_fields` + metadata). Table columns,
  CSV headers (ADR-0007), RDF export, import mapping and the frontend column picker all read `PropertyRegistry`; nothing else lists properties.
- Derived properties (ADR-0011) are declared in the registry as `derived=True` and are not model fields that can be written.
- **Pydantic runs only in the backend.** The frontend gets types through OpenAPI → generated TypeScript client (WP-003) and gets the registry
  as data from `GET /api/registry/{type}`.
- **Record types are not Pydantic models.** Records are validated against JSON Schema generated from the profile (ADR-0017), in the
  backend (`jsonschema`) and in the frontend (ajv).
- `skos:ConceptScheme` is a registry type with its own model (`title`, `description`, `license`, `creator`, `contributor`, `publisher`, `subject`,
  `seeAlso`, …; `hasTopConcept` is derived), but its data is stored on the `Project`, not as a `Resource` (ADR-0011). `inScheme`,
  `topConceptOf` and `hasTopConcept` are generated: every concept is `inScheme`, concepts without `broader` are top concepts.
- Unknown predicates found on import are listed in the import report and dropped (MVP). Adding a property = adding one field.

## Consequences
- `docs/reference/propertyMappings.json` is superseded; it stays as a lookup list only.
- A test asserts that every registry entry has an IRI, a CSV header and an RDF mapping, and that registry CSV headers match ADR-0007.
