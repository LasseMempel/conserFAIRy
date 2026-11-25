# ADR-0010: Cardinality, obligation and SHACL belong to the profile

Status: accepted (2026-11-05, revised 2026-11-06 with ADR-0017 and ADR-0019; revised 2026-11-25 by the human: two severity levels, Q56)

## Decision
- The ontology (OWL) stays generic: no cardinalities, no `repeatable`, no `obligation`, no vocabulary bindings.
- The **profile** is the single place for form-level rules per field: `repeatable`, `obligation`, widget, unit options, order, group, bindings.
  Laypeople never see SHACL; they edit the profile in the profile editor.
- **SHACL is generated from the profile** and is also its exchange format (ADR-0019, `docs/import-formats.md § SHACL profile`).
  Mapping: `repeatable=false` → `sh:maxCount 1`; `mandatory` → `sh:minCount 1` + `sh:severity sh:Violation`; `recommended` → `sh:minCount 1` +
  `sh:Warning`; value constraints (datatype, class, allowed values, range) are `sh:Violation` whatever the obligation, a vocabulary
  binding is `sh:Warning` (ADR-0021), each in its own property shape on the same path (2026-11-25, WP-213); `conditional`/`optional` → no cardinality (`conditional` keeps its condition text in `sh:description`); `sh:class`/`sh:datatype`
  from the field's value kind and the property range. `cfy:obligation` carries the obligation explicitly so the round trip is lossless.
- A SHACL `sh:Violation` is a report entry; it never blocks saving, release or export (ADR-0017).
- Record exports can be validated against the profile's shapes with `pyshacl` (report shown in the UI and downloadable).
- In-form validation uses the JSON Schemas generated from the same profile, so form and SHACL cannot drift.

## Consequences
- Profile import/export: WP-016/WP-017. Record export + SHACL report: WP-025.
