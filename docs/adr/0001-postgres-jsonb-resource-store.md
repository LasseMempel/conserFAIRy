# ADR-0001: PostgreSQL/JSONB as the primary store, RDF derived

Status: accepted (2026-11-04, amended 2026-11-06 by ADR-0015)

## Decision
- Every vocabulary concept, ontology element and record entity is one `Resource` row with a JSONB `data` document.
  Links between resources are copied into `ResourceLink` on every write.
- PostgreSQL is used in development and production. SQLite is removed.
- RDF is a derived export (rdflib/pyoxigraph) built deterministically from the JSON. An Oxigraph store is an optional,
  rebuildable read model for SPARQL, added after the MVP; it is never the primary copy.

## Why
Collaboration, roles, comments, suggestions and history are relational problems; triple stores handle them poorly.
Profiles vary per project, so a table per class does not work. JSONB fits multilingual SKOS maps and nested forms.
Scale (thousands of concepts per vocabulary) is no performance concern.

## Consequences
- Graph traversals (hierarchy, cycles, where-used) go only through `GraphService` (ADR-0015); arbitrary pattern queries belong to SPARQL later.
- Built-in types (SKOS, OWL) are validated by a Pydantic model per `Resource.type` (ADR-0016); records by the profile's JSON Schema (ADR-0017).
- Spike WP-011 validates this model with the real `fixtures/seeds/conservationthesaurus.ttl` (1024 concepts) before building on it.
- If Oxigraph is embedded later, it must run as its own container (single writer), not inside Gunicorn workers.
