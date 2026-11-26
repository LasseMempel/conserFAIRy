# WP-076: RDF writer and SHACL report agree with the validator

Status: done   <!-- ready set by the human 2026-11-25 ("yes") -->

Tier: strong+review   ·   Depends on: WP-025   ·   Size: M (one commit series)
<!-- +review: `core/services/importers/` (AUDIT-4 refusal on import) and the SHACL report endpoints' output. -->

## Goal
A record that the validator calls fine conforms in the in-app SHACL report and in external validators, and the two report the same
problems at the same level: literals typed by their lexical form (integer, gYear, langString; decimal done in WP-161), values at
steps with a class typed with that class, empty values skipped, a mandatory field with inner steps needs its own value, an inverse
step ending in a literal refused, number options normalised. Validator and writer share one module of pure value helpers, so they
cannot drift. The two-level severity model (AUDIT-16, Q56) is WP-213.

## Read first
`docs/audit/2026-11/01-cross-cutting-correctness.md` § AUDIT-2, AUDIT-3, AUDIT-4 and § Low (rows AUDIT-12, 13, 25);
`docs/audit/2026-11/05-duplication-and-bloat.md` § Refactor candidates (#1, #5);
`backend/core/services/exporters/records.py` (`_object`, `_value`, `_literal`); `backend/core/services/exporters/shacl.py`
(`_field`, `_options`); `backend/core/services/record_validation.py`; `backend/core/schemas/profiles.py`
(`ProfileField.consistent`); `backend/core/tests_audit.py` (markers 2, 3, 4, 12, 13).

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
5. Roadmap: audit rows done; `docs/STATUS.md`
   (Records line), `CHANGELOG.md`.

## Acceptance criteria
- `core/tests_audit.py` has no markers for AUDIT-2, 3, 4, 12, 13 and those tests pass; a new AUDIT-25 test passes.
- A fully filled KuR example record conforms in the in-app report and after a Turtle round trip in pyshacl.

## Tests required
Helpers module (each helper); the audit tests unmarked; one top-level field of every datatype in the "fully filled record conforms"
test; profile rule `profile.inverse_literal` (API 422 with code) and the importer report entry.

## Out of scope
Severity levels (WP-213). Language maps for text fields (WP-131). Inferred statements (WP-143). Record CSV (WP-041).

## Review focus
No string-built RDF (ADR-0018): literals via rdflib with explicit datatype; the new profile refusal cannot be bypassed through
`PUT /profile` or the SHACL import.

## Decisions
- D1 **Decided (human 2026-11-25, Q152): `rdf:langString` fields map to `xsd:string` on import, reported in the import report**, until WP-131
  adds language maps and restores `rdf:langString`.
- D2 Severity (Q56) moved to WP-213.
- D3 **Decided (human 2026-11-25): number options are normalised on save of the form** (`"1.0"` → `"1"` in a whole-number field, `"1.30"` →
  `"1.3"` in a decimal field); an option that is not a valid number of the field's type (`"1.3"` or `"1,3"` in a whole-number
  field) is refused with `profile.option_invalid` (ADR-0027), never rounded. Record values are never changed: a value that does not
  fit shows in the report (WP-213).

## Human steps
None.

## Result
- `core/services/record_values.py` (new, pure): XSD constants, `escape_key`/`pointer`, `is_empty` (`None`, `""`, lists of only
  empty entries, `{}` where the step holds a field's own value; `{}` of a section or intermediate step stays a thing whose parts
  are missing), `is_iso_date`, `is_number`, `lexical(value, datatype)` (the one literal rule: lexical form or None; unknown
  datatypes never fit) and `number_option` (canonical, never rounded). Validator, writer, `profile_schema`, `schemas/profiles`,
  `record_links` and `record_export` import from it; the duplicates are gone. `ReleaseService.by_ref({project, version})` replaces
  the three release lookups (`profiles.derive`, `RecordExportService.release`, `RecordRdfWriter._ranges`); `ProfileSource.of_release`
  looks up a project, not a release, and stays.
- Writer: `_literal` types by `lexical` (gYear, boolean, integer, decimal, date; plain text when the value does not fit); every value
  node (IRI, name node, free-text node) is typed with its step class, references with the step class before `target_class`; empty
  values and entries are skipped, as in the validator.
- Validator: `value.format` for every text/number/date value that `lexical` refuses (was: xsd:date only; now also gYear and
  datatypes outside the list, which SHACL reports too); a field with inner steps and no own value is `field.missing` /
  `field.recommended`; options are matched by lexical form.
- `ProfileField.consistent`: `profile.inverse_literal` (text, number or date at an inverse last step) and `profile.option_invalid`;
  number options are stored canonically (D3). The SHACL import skips such a field as unsupported ("inverse path ending in a
  literal value") and reads `rdf:langString` as `xsd:string` with a report note (D1). Both codes translated (de, en).
- Conformance schema unchanged (no `required` for `@value`, so no `SCHEMA_VERSION` bump): the form's live warnings are as before.
- Tests: `tests_record_values.py` (helpers, both rules in schema and API, canonical options stored, importer entries);
  `tests_audit.py` markers 2, 3, 4, 12, 13 removed, AUDIT-25 test added; `tests_exports.py`: one field of every datatype conforms in
  both reports, the KuR records also conform after a Turtle round trip in pyshacl, `sample` writes a name into text-or-URI fields.
- Rewritten tests: `tests_audit.py::test_inverse_step_with_a_literal_value_is_exportable` → `…_is_refused` (the combination is now
  refused; the export check runs on a text-or-URI field); the langString case of `test_imported_datatypes_are_exported_with_their_type`
  moved to the import test (D1), gYear gained a non-year case; `tests_exports.py::test_numbers_are_typed_by_their_field` no longer
  expects `Literal(3)` for a number without datatype (number fields always have one; a value that does not fit is plain text).
- Open: Q167 (a field with inner steps: `sh:datatype` lands on the `rdf:value` node, and SHACL cannot see a missing own value).

## Review
2026-11-26, reviewer Claude Opus 5.5 (batch review of queue lines 1–3, diff `reviewed..ae3220f`).
- `record_values.py` is pure and the one literal rule for validator, writer and option matching; duplicates are gone (`rg
  "ISO_DATE|_escape|def pointer"`). D3 normalisation on save tested; options never rounded.
- Finding (open, row Q175): a datatype outside `lexical`'s list "never fits". The designer copies any XSD range of a datatype
  property into the field (`PropertyCandidates.value_kind`: e.g. `xsd:dateTime`, `xsd:double`, `xsd:nonNegativeInteger`), the
  profile API accepts any datatype and the SHACL import keeps one after reporting it. Such a field now shows `value.format`
  (violation) for every value, also valid ones; before WP-076 only `xsd:date` was checked. Writer and SHACL agree (plain text
  fails `sh:datatype`), so the two reports stay one truth, but the form is wrong for those fields. A decision, not a local fix.
  The KuR seed uses only string, boolean, date and decimal (not affected).
- Verdict: **pass** (finding deferred to Q175).
