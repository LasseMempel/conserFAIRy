# Architecture Decision Records (index)

An ADR records one accepted decision and why. Agents read **this index** and only the ADRs their work package lists.

| ADR | Rule in one line |
|---|---|
| [0001](0001-postgres-jsonb-resource-store.md) | PostgreSQL + JSONB `Resource` rows are the primary store; RDF is always derived; Oxigraph only as optional read model. |
| [0002](0002-uri-policy.md) | Platform URIs = `BASE_URI + slug/ + local_id`; 6-char notations; kept original URIs are the `local_id` (modes: ADR-0020); staging before first commit. |
| [0003](0003-ontology-profile-record.md) | Ontology → Profile → Record; forms come from profile-generated JSON Schema; inline vs reference nesting, max depth 3; own form renderer (Q8). |
| [0004](0004-releases-and-deprecation.md) | No version control: immutable release snapshots, deprecation (`owl:deprecated`, `dct:isReplacedBy` internal or external) instead of deletion, change log from suggestions. |
| [0005](0005-roles-without-guardian.md) | Project-level roles owner/editor/contributor/viewer; all checks in `core/permissions.py`; no django-guardian. |
| [0006](0006-docker-same-origin-deployment.md) | Docker Compose stack (db, backend, web); same origin in dev and prod. |
| [0007](0007-vocabulary-csv-format.md) | Vocabulary CSV headers are SKOS local names with `@lang`; `|` separates values (`\|` inside one); `broader` = parent notation; `deprecated`/`isReplacedBy`. |
| [0008](0008-vocabulary-sources-and-bindings.md) | Concept values are `{uri, label}`; sources via backend adapters; bindings live in the profile, overridable per project. |
| [0009](0009-provenance-and-rights.md) | License and provenance per project, not per concept; publish gate instead of export blocks. |
| [0010](0010-profile-shacl-validation.md) | Cardinality/obligation live in the profile, not in OWL; SHACL generated from it; two levels (violation, warning) by what is wrong; a Violation never blocks. |
| [0011](0011-project-metadata-and-derived-properties.md) | Vocabulary = one `ConceptScheme` (model, stored on `Project`) + concepts; derived properties (`narrower`, `inScheme`, top concepts, `notation`, URI) are never stored; a code from the file is, unique per project (Q183, Q184). |
| [0012](0012-concept-property-registry-and-vocabulary-ui.md) | One property registry drives table, forms, CSV, RDF; only `broader` stored; table is the default vocabulary view. |
| [0013](0013-discussions-open-closed.md) | Annotation roots are open/closed with an outcome; soft deletion; project-wide discussion view. |
| [0014](0014-ontology-sources-and-base-releases.md) | App is domain-agnostic; ontology elements keep canonical URIs; frozen/foreign elements are extended, never edited (modes: ADR-0020). |
| [0015](0015-graph-queries.md) | Graph traversal only in `GraphService`: `ResourceLink` adjacency list + recursive CTEs; ETag via `Project.revision`. |
| [0016](0016-pydantic-models-as-property-registry.md) | Pydantic models of built-in types (incl. `ConceptScheme`) are the single source; the registry is introspected from them; Pydantic is backend-only. |
| [0017](0017-record-validation-warn-not-block.md) | Records: structure errors block saving, conformance (mandatory, bindings) only produces stored warnings. |
| [0018](0018-user-input-and-output-encoding.md) | Validate input, encode on output; no raw HTML; ORM/rdflib only; parsers never fetch from the network. |
| [0019](0019-profile-projects-and-shacl-exchange.md) | Profiles are projects (many per ontology, reusable, derivable); SHACL + `cfy:` annotations is their import/export format. |
| [0020](0020-import-modes-and-namespaces.md) | Import asks frozen/editable → continue own work or reuse as new → namespace; reused concepts get new URIs, reused ontology elements keep theirs; published = in a release. |
| [0021](0021-free-text-concept-values.md) | Concept fields accept a picked concept, a manual URI or free text; free text and off-binding values only warn; no dummy URIs. |
| [0022](0022-inline-depth.md) | No fixed inline depth: safety cap 10, cycles as references; the form drills down beyond level 3. |
| [0023](0023-plain-language-first.md) | Plain language first: tier-1 screens (documenting, forms, setup) show no IRIs/semantic terms; technical details on demand; one glossary. |
| [0024](0024-writes-carry-their-base-version.md) | An editable copy keeps the version it was read at and sends it back; stored drafts merge on restore; dependent writes lock the project row. |
| [0025](0025-platform-uris-versions-and-upgrades.md) | A conserFAIRy URI is defined by one project, others only reference it from one release; releases have version IRIs; upgrades are opt-in with a dry-run report. |
| [0026](0026-organisations-and-institutional-namespaces.md) | Site admins verify organisations; organisation projects live at `BASE_URI/segment/slug/`; memberships carry their source so federated login can come later. |
| [0027](0027-error-codes.md) | Service errors carry a dotted `code` + JSON-safe `params` (body only grows: `code`, `params`, `items`); the UI translates, the English `detail` stays for technical details. |
| [0028](0028-records-are-things-forms-are-views.md) | Every instance is a record with its own address (identifier field or UUID); a form is a set of class forms; a relation to a class with its own page links records ("+ add" and "+ link existing"), else it is a part; any class form is a starting point; the designer is a tree over the class forms (2026-11-26). |
| [0029](0029-cidoc-crm-reference-model.md) | CIDOC CRM (+ extensions, CPM) shipped as reference model; inheritance only as suggestions; term classes = subclasses of `E55_Type`/`skos:Concept`; domain/range lists; inverses stored once; no CRM checks (WP-208). |
| [0030](0030-documentation-csv-format.md) | Documentation records import from one CSV: columns `<word>: <field>` from the pinned form, rows with the same identifier are one record, relations by mode, more values in repeated columns (no separator), dry run, template and export in the same format. |
| [0031](0031-one-life-cycle-for-every-address.md) | Every resource (records included) gets a notation, fixed when first saved; no rename: delete while unreleased, else deprecate with optional `replaced_by`, which inherits the project's own links; slugs fixed at creation; class forms have no word or identifier field. |
| [0032](0032-own-and-foreign-by-namespace.md) | Own vs foreign follows the namespace; `frozen` is the only read-only mode; every editable ontology may build on others; data model elements are linked, terms linked or copied with `exactMatch`; `origin` is provenance. |

New ADR: copy the shape of an existing one (Status, Decision, Why/Options, Consequences), add a row here.
