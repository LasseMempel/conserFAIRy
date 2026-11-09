# ADR-0014: Ontology sources, immutable base releases, domain-agnostic app

Status: accepted (2026-11-05; import modes revised by ADR-0020 on 2026-11-09)

## Decision
- The app is domain-agnostic. The conservation ontology (`kur-core`) is a **shipped seed**: a public ontology project installed from a fixture, offered by default
  when creating a documentation project. It is not hard-wired and nothing has to be deleted to use another ontology.
- Creating an ontology project: empty, from a local RDF file (Turtle, RDF/XML, JSON-LD; MVP), as an extension of an existing ontology project, or later (backlog,
  WP-067) from a remote source (TS4NFDI terminology service / OLS API) via an adapter like the vocabulary adapters.
- Import modes (`frozen`, `continued`, `reused`) and what keeps its URI: ADR-0020. A shipped or `frozen` ontology is a **base release**: immutable.
  A `continued` ontology also starts with a base release but stays editable. In a `reused` ontology only the ontology URI is new; reused elements keep
  their canonical URIs, are read-only and can only be included or removed (never deprecated).
- Frozen and reused elements are extended, not edited: own subclasses/properties, hide/relabel in the profile) and may move relations
  (source/target) only on their own extension elements (ADR-0003/0004).
- Import reads classes, object/datatype properties, domain/range, `subClassOf`/`subPropertyOf`, labels and definitions. Other axioms (restrictions, unions, ...) are
  ignored and listed in an import report. Dependencies on other ontologies (for example CIDOC CRM) are expressed as `imports` between ontology projects; CRM is a
  shipped seed as well.
- Profiles do not have to use every class/property of an ontology, so smaller or different datasets can be expressed on the same base.
- "Application profile" in the DCAP sense is our **Profile** (fields, cardinality, obligation, widgets, bindings; ADR-0010), not an ontology.

## Elements of imported ontologies (for example CIDOC CRM)
- Canonical URIs are always kept (`local_id` = full URI, like `frozen` vocabularies). The app mints nothing for them and its resolver does not serve these URIs.
- Every element still has a **read-only detail page** in the app (labels, definition, hierarchy, domain/range, where used in profiles), reached by a UI route with the
  URL-encoded `local_id`, plus a link "open canonical URI". Users need it to choose classes and properties.
- **No discussion and no change suggestions** on imported elements in the MVP (comments on them are backlog). Discussion and suggestions exist for own elements only
  (native ontology projects, extension elements).
- Exports and RDF always use the canonical URIs.

## Access to resolved PIDs
- Public project: PID → w3id → resolver → 303 → UI page (anonymous read). Private project: unauthenticated users are sent to login, users without rights get 404
  (existence is not revealed). RDF requests for private resources answer 401/404. Deprecated resources show a banner with the replacement.
