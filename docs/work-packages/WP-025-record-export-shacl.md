# WP-025: Record export (Turtle, JSON-LD) and SHACL report

Status: done

Tier: strong   ·   Depends on: WP-017, WP-024   ·   Size: M

## Goal
Records of a documentation project can be downloaded as RDF (Turtle, JSON-LD), one record or the whole project or a release, and validated
against the pinned profile's SHACL shapes with `pyshacl`; the report is shown in the UI and downloadable. A Violation never blocks (ADR-0010).

## Read first
`docs/adr/0010-profile-shacl-validation.md`; `docs/adr/0021-free-text-concept-values.md` § Decision (export of free text);
`docs/adr/0001-postgres-jsonb-resource-store.md` (RDF derived); `docs/import-formats.md` § SHACL profile (value kinds, intermediate steps,
CRM-style names); `docs/domain-model.md` § Resource data format, § Identifiers; `backend/core/services/profile_tree.py`,
`backend/core/services/exporters/shacl.py`; WP-024 `RecordService`.

## Tasks
1. `core/services/exporters/records.py: RecordRdfWriter` (rdflib, walks `ProfileTree` so keys → path steps never drift):
   record URI = project namespace + `local_id`, `rdf:type` root class; inverse steps reversed; qualified steps typed with their class;
   intermediate steps and inline sections as nodes typed with the step class (D2); repeating steps → several triples; `@value` → the step's value;
   literals with the field datatype (dates/numbers as typed literals only when they parse, else plain string — dirty data stays exportable);
   concept `{uri}` → IRI plus its stored `rdfs:label` per language (D3); free text → typed blank node of the field's range class with
   `rdfs:label`@lang (ADR-0021); `text_or_uri` names → `P1_is_identified_by [ a crm:E41_Appellation ; crm:P190_has_symbolic_content "…" ]`;
   references `{ref}` → record URI, `{uri}` → IRI, `{identifier}` (WP-024) → blank node of the target class with
   `crm:P1_is_identified_by [ a crm:E42_Identifier ; crm:P190_has_symbolic_content "…" ]`.
   Every export carries a header node (record, project or release) with `dcterms:conformsTo` = the pinned profile release (profile project URI
   + version) and the project license; ontology, shapes and vocabularies are referenced by URI, not included (D5).
2. `core/services/record_shacl.py: RecordShaclService`: data graph of the records + shapes from `ShaclProfileWriter` of the pinned release →
   `pyshacl` report (focus node, path, severity, message) mapped to record id and JSON pointer where possible.
3. API: `GET /api/projects/{slug}/records/{id}/export?format=ttl|jsonld`, `GET /api/projects/{slug}/export?format=` (all records, live),
   `GET /api/projects/{slug}/releases/{version}/export?format=` (documentation releases; snapshot), `GET /api/projects/{slug}/records/{id}/shacl`
   and `GET /api/projects/{slug}/shacl` (report JSON; `?format=ttl` = the raw `sh:ValidationReport`). Read permission as the record list.
4. Frontend: record page and list get "Download (Turtle | JSON-LD)" and a "SHACL report" panel (severity, field label, message; link to the
   field in the form); the releases tab of documentation projects offers RDF downloads next to JSON.
5. Documentation release snapshots record the pinned profile release (`snapshot["pinned_profile"] = {project, version}`, `ReleaseService.snapshot`),
   so a release export and its SHACL report always use the profile it was made with.
6. `pyshacl` moves from dev to runtime dependency (D1).

## Acceptance criteria
- A KuR record with values in every value kind exports to Turtle that rdflib parses back; the round trip of the triple count is tested.
- The exported Turtle of a fully filled seed record conforms to the KuR shapes (pyshacl `conforms=True`); an empty record yields one
  Violation per mandatory field, and saving/downloading still works.
- Free text in a concept field → typed blank node with the label and language; no dummy URI appears.
- Export of a private project: 404 for non-members; the release export equals the release snapshot even after later edits.

## Tests required
Writer unit tests per value kind and step type (inverse, qualified, intermediate, repeat, `@value`, free text, appellation, references), SHACL
report tests (conforms, violations mapped to pointers), permission tests for every endpoint (allowed and denied), frontend tests for download
links and report panel.

## Out of scope
Public resolver/content negotiation (WP-038), record CSV (WP-041), DCAT (WP-068), SKOS export of vocabularies (WP-036).

## Decisions (2026-11-10, Q40)
D1 `pyshacl` becomes a runtime dependency. D2 inline sections and intermediate steps are blank nodes typed with the step class (simple MVP
model; the LOD export model is revisited later, Q42). D3 concept IRIs are exported with their stored labels. D4 the SHACL report is computed on
demand and never stored; the form already shows the JSON Schema issues, the report proves that the exported RDF conforms to the shapes and
can be reproduced by others. D5 MVP exports records only (one, all, release) and reference ontology/shapes/vocabularies by URI; RDF views and
downloads for every resource kind and a combined package export are a backlog row (WP-047).

## Result (2026-11-10)
- Record validation uses the profile's shapes with `sh:targetClass` kept only on the root shape: section shapes are reached via
  `sh:node`, and their target classes would otherwise validate *referenced* things (an `Objekt` a record points to, typed by the
  reference) as if they were inline parts. The exchange format (`…/profile/shapes.ttl`) is unchanged.
- Reference IRIs and identifier nodes are typed with the field's target class, so qualified shapes (`sh:class`) can match them.
- Free text in a concept field is a blank node; the shapes require an IRI there, so the report lists it as a Violation (the app's own
  issue is a warning, ADR-0021). Fields with inner steps write their own literal value as `rdf:value` of the step node.
- A fully filled KuR record (every field) conforms; an empty one yields a Violation per mandatory and a Warning per recommended top-level field.

## Review
2026-11-10 · Claude Opus 5.5 (batch WP-046/024/025/045; diff since `reviewed`; `docs/review-checklist.md`) · `make test` green.

1. **Fixed** — `backend/core/services/exporters/records.py:132`: record values are not checked as IRIs on input (`format: uri` is an
   annotation only), but the writer turned concept `uri`, reference `uri`/`ref`, `uri` and `text_or_uri` values into `URIRef`s as long as they
   started with `http://`/`https://`/`urn:`. A value such as `http://a b` (the form only hints, it does not block) made rdflib refuse the
   Turtle serialization: 500 for the record export, the project export and the SHACL report as Turtle, and, since releases are immutable,
   permanently for every release containing that record. New `is_valid_iri` (`backend/core/services/identifiers.py`); malformed values are
   exported as dirty data instead: `uri` as a literal, `text_or_uri` as an appellation, a concept as a typed blank node labelled with the
   value, a reference as an `E42_Identifier` node. Test: `test_invalid_iris_stay_exportable` (fails on the old code). Whether such values
   should be rejected or warned about on input is open question Q45.
2. Note (no change) — `backend/core/api/exports.py:62`: the project-wide SHACL report (and export) is computed on demand for anyone who can
   read the project, anonymous users of public projects included. Fine at MVP sizes; for large public projects it is a cheap way to load the
   server (rate limit or cache with WP-048 / before production).
3. Note (no change) — `pyshacl` moved to runtime (D1, named in the package). Export endpoints: allowed/denied tests in `test_api_permissions`;
   `Content-Disposition` names come from an existing slug, a UUID and a validated version; no network access (`no_network` fixture).

Verdict: **pass** (finding 1 fixed in the review session).

## Human steps
None.
