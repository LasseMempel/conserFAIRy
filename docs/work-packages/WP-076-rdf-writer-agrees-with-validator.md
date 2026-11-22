# WP-076: RDF writer and SHACL report agree with the validator

Status: draft

Tier: strong+review   ·   Depends on: WP-025   ·   Size: M (one commit series)
<!-- +review: `core/services/importers/` (AUDIT-4 refusal on import) and the SHACL report endpoints' output. -->

## Goal
A record that the validator calls fine conforms in the in-app SHACL report and in external validators, and the two report the same
problems at the same level: literals typed by their lexical form (integer, gYear, langString; decimal done in WP-161), values at
steps with a class typed with that class, empty values skipped, a mandatory field with inner steps needs its own value, an inverse
step ending in a literal refused, number options normalised, value problems of optional and conditional fields reported as
warnings (Q56, amends ADR-0010). Validator and writer share one module of pure value helpers, so they cannot drift.

## Read first
`docs/audit/2026-11/01-cross-cutting-correctness.md` § AUDIT-2, AUDIT-3, AUDIT-4, AUDIT-16 and § Low (rows AUDIT-12, 13, 25);
`docs/audit/2026-11/05-duplication-and-bloat.md` § Refactor candidates (#1, #5); `docs/open-questions.md` § Q56;
`backend/core/services/exporters/records.py` (`_object`, `_value`, `_literal`); `backend/core/services/exporters/shacl.py`
(`_field`, `_options`, `SEVERITY`); `backend/core/services/record_validation.py`; `backend/core/schemas/profiles.py`
(`ProfileField.consistent`); `backend/core/tests_audit.py` (markers 2, 3, 4, 12, 13, 16).

## Seams
- `core/tests_audit.py`: each fixed finding loses its `@audit(n)` marker and the test passes (STATUS rule); AUDIT-25 has no marker
  yet: add the test with the fix.
- Stored issues (`RecordValidator`, ADR-0017) and the SHACL report (`RecordExportService.shacl`) read the same helpers; the record
  form's warnings (frontend) are unchanged in wording; `tests_records*.py`, `tests_exports.py`.
- `SCHEMA_VERSION` bump if generated record schemas change (AUDIT-13 may add `required` for `@value`).
- Profile import (`importers/shacl.py`): an inverse path ending in a literal is reported as unsupported, not imported; the KuR seed
  has none (check: `make demo`).
- Exports are cached per project state: cache keys unchanged (writer output changes only with the code, deploys clear the cache).
- WP-131 (year, date-time, multilingual text end to end) builds on the helpers; langString here only as D1 says.

## Tasks
1. `core/services/record_values.py` (pure helpers, tested): XSD constants, ISO date/gYear checks, lexical number forms, JSON pointer
   escaping, "empty" (`""`, `[]`, `{}` without `@value`); validator, writer and SHACL exporter import them (duplicates removed, audit
   05 #1); `ReleaseService.by_ref` for the four release lookups (audit 05 #5).
2. Writer (`exporters/records.py`): literals by lexical form per datatype (AUDIT-2, D1); values and references typed with the step
   class before `target_class` (AUDIT-3); empty values skipped (AUDIT-12).
3. Validator: a mandatory field with inner steps and no `@value` → `field.missing` (AUDIT-13); number options compared as the SHACL
   side does (normalised on profile save, AUDIT-25).
4. `ProfileField.consistent`: inverse last step with a literal value kind → `profile.inverse_literal` (ADR-0027); importer reports it
   as unsupported (AUDIT-4).
5. SHACL exporter: `sh:severity sh:Warning` on property shapes of optional and conditional fields (AUDIT-16, Q56, D2).
6. ADR-0010 amended by the human (D2); Q56 to `docs/archive/decided-questions.md`; roadmap: audit rows done; `docs/STATUS.md`
   (Records line), `CHANGELOG.md`.

## Acceptance criteria
- `core/tests_audit.py` has no markers for AUDIT-2, 3, 4, 12, 13, 16 and those tests pass; a new AUDIT-25 test passes.
- A fully filled KuR example record conforms in the in-app report and after a Turtle round trip in pyshacl.
- Free text in an optional term field is a warning in both the stored issues and the SHACL report.

## Tests required
Helpers module (each helper); the audit tests unmarked; one top-level field of every datatype in the "fully filled record conforms"
test; profile rule `profile.inverse_literal` (API 422 with code) and the importer report entry; severity test per obligation.

## Out of scope
Language maps for text fields (WP-131). Inferred statements (WP-143). Record CSV (WP-041).

## Review focus
No string-built RDF (ADR-0018): literals via rdflib with explicit datatype; the new profile refusal cannot be bypassed through
`PUT /profile` or the SHACL import; severity change does not turn a mandatory miss into a warning.

## Decisions
- D1 **`rdf:langString` fields (AUDIT-2): no language stored today.** (a) import maps them to `xsd:string` and reports it, until
  WP-131 adds language maps; (b) store one language per field now (domain model change). **Recommendation: (a)**, cross-package note
  in Q152.
- D2 **Q56 / AUDIT-16: severity of value problems in optional and conditional fields.** **Recommendation: `sh:Warning`**, and the
  human amends ADR-0010 with one sentence: "Value constraints of optional and conditional fields are `sh:Warning`; only missing
  mandatory values are `sh:Violation`."
- D3 **AUDIT-25: normalise number options on save** (`"1.0"` → `"1"` for integer fields, canonical decimal form) vs compare
  numerically in SHACL (not possible with `sh:in`). **Recommendation: normalise on save.**

## Human steps
Amend ADR-0010 (D2) when approving.

## Result

## Review
