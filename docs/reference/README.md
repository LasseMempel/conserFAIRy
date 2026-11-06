# Reference material (not authoritative)

- `pydantic-drafts/`: early Pydantic drafts (Concept, ConceptScheme, Label, Person, Annotation, Dublin Core). Input for WP-011 only;
  remodel freely. The real models live in `backend/core/schemas/` and are the source of the property registry (ADR-0016).
- `propertyMappings.json`: legacy key → IRI list. Superseded by the property registry (ADR-0016); kept to look up IRIs.

Seed data for the MVP lives in `fixtures/seeds/` (see `fixtures/seeds/README.md`).
