# ADR-0001: PostgreSQL/JSONB as the primary store, RDF derived

Status: accepted (2026-11-04)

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
- Do not write generic graph queries in SQL; they belong to SPARQL later.
- A Pydantic model per `Resource.type` validates `data` on write.
- Spike WP-011 validates this model with the real `scheme.ttl` (1021 concepts) before building on it.
- If Oxigraph is embedded later, it must run as its own container (single writer), not inside Gunicorn workers.
