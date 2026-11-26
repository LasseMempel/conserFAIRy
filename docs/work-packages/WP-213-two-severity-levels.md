# WP-213: Two severity levels, the same in the form and in the check report

Status: done   <!-- ready set by the human 2026-11-25 ("yes") -->

Tier: strong+review   ·   Depends on: WP-076, WP-205, WP-217 (data format decision; human 2026-11-25)   ·   Size: M (one commit series; split from WP-076, 2026-11-25)
<!-- +review: `core/services/importers/` (the SHACL import reads the split shapes back). -->

## Goal
Every problem a record can have is a **violation** or a **warning**, the same in the stored issues (the record form), the in-app
SHACL report and external validators; neither ever blocks saving, release or export (only broken data structure blocks saving,
ADR-0017). The level follows *what is wrong*; a field's obligation only matters when the field is empty (Q56, AUDIT-16;
human 2026-11-25). ADR-0010 and ADR-0017 are amended accordingly.

| What is wrong | Level |
|---|---|
| Mandatory field empty | violation |
| Recommended field empty | warning |
| Optional or conditional field empty | nothing (a condition is free text the app cannot check) |

Nested fields are judged only where their parent has a value (as today, `RecordValidator._walk`; SHACL node shapes apply only to
existing values): a mandatory field inside a filled optional or conditional section is a violation when empty; inside an empty
section, nothing.
| Wrong kind of value (text in a number or date field, not a valid address) | violation, whatever the obligation |
| Outside the form's rules (not in the allowed list, number out of range) | violation, whatever the obligation |
| Free text or a term from another vocabulary in a term field (ADR-0021) | warning |

## Read first
`docs/adr/0010-profile-shacl-validation.md` § Decision; `docs/adr/0017-record-validation-warn-not-block.md` § Decision;
`docs/audit/2026-11/01-cross-cutting-correctness.md` § AUDIT-16; `docs/open-questions.md` Q167, Q169, Q170;
`docs/archive/spikes/data-format.md` § Findings all three share; `backend/core/services/record_validation.py`;
`backend/core/services/exporters/shacl.py` (`SEVERITY`, `_field`); `backend/core/services/importers/shacl_fields.py`;
`frontend/src/components/record-form/field-shell.tsx`, `form-context.tsx` (`StoredIssue`); `docs/design/ui-glossary.md`.

## Seams
- Stored issue levels change from `warning|info` to `violation|warning` (`issue()` in `record_validation.py`, `StoredIssue`, the
  records list filter `issues=`); `make api-check`. Stored issues of existing records are recomputed on their next write; dev
  databases are reset (no backward compatibility in dev).
- SHACL: one property shape cannot carry two severities, so a field writes its cardinality shape (severity by obligation) and its
  value shape (`sh:datatype`/`sh:class`/`sh:in`, Violation; vocabulary binding, Warning) as separate property shapes on the same
  path. Qualified steps (WP-205) keep their `sh:qualifiedValueShape` on the cardinality shape.
- SHACL import (`importers/shacl.py`, `shacl_fields.py`) merges shapes on the same path back into one field: round trip in
  `core/tests_profiles.py`; KuR form export → import keeps every field.
- The in-app report (`RecordExportService.shacl`) and stored issues give the same level for the same problem: one test per row of
  the table.
- A field with inner steps (a value plus parts, Q167): its value shape constrains `rdf:value` (`sh:property [ sh:path rdf:value ;
  sh:datatype … ]`, `sh:minCount 1` on the cardinality side if mandatory), and the SHACL import reads that inner shape back as the
  field's own value (round trip). WP-215's `spikes/linkml/cases.py` showed the shape (spike code is deleted; the case is rebuilt
  as a test).
- `RecordExportService._result` (Q169): a `sh:node` result takes the most severe level of its inner results, not the outer shape's.
- Number options in `sh:in` (Q170): first check on the app's own export; if a stored `1.0` fails against "1", the options are written
  in the record values' canonical form.
- `core/tests_audit.py`: the AUDIT-16 marker goes.

## Tasks
1. Validator: the table's levels; codes unchanged (`field.missing`, `field.recommended`, `value.format`, `value.option`,
   `concept.free_text`).
2. SHACL exporter and importer as in Seams.
3. Q167, Q169, Q170 as in Seams (human 2026-11-25, Q168 decision); close the three rows in `docs/open-questions.md`.
4. Frontend: both levels shown with their glossary words (violation in the destructive colour, warning muted); records list filter
   follows; i18n de + en.
5. ADR-0010 and ADR-0017 already amended at approval (human 2026-11-25); Q56 already decided; `docs/STATUS.md` (Records line), `CHANGELOG.md`.

## Acceptance criteria
- Each row of the table gives the same level in the stored issues and in the SHACL report.
- A conditional section with a value and an empty mandatory field inside is a violation in both; the same section left empty gives
  no issue.
- A filled number with its unit gives no SHACL result; the same field without its own value gives the mandatory violation in both
  (Q167). A nested node with only warnings is reported as a warning (Q169). A number option and its stored value agree in both (Q170).
- A record with every mandatory value and only free text in a term field has warnings only, and passes pyshacl's `conforms` check
  for violations.

## Tests required
Validator per table row and the nested case (conditional section filled / empty); SHACL export shapes per obligation and value kind; import round trip; report = stored issues per row;
Q167 (filled / own value missing, export and import round trip), Q169, Q170;
vitest: issue colours and the list filter.

## Out of scope
Blocking anything on a violation (never, ADR-0010). Language maps (WP-131).

## Review focus
The split shapes do not loosen a constraint (every former `sh:datatype`/`sh:class`/`sh:in` still written); a mandatory miss is never
a warning; the import cannot be tricked into dropping a constraint by unusual shape order.

## Decisions
- D1 **Decided (human 2026-11-25): two levels, violation and warning, as in the table; neither blocks records.** Free text or another
  vocabulary's term in a term field stays a warning (ADR-0021).
- D2 **Decided (human 2026-11-25): conditional fields left empty give no issue** (the condition is free text the app cannot
  evaluate; the badge "Required if applicable" leaves it to the documenter). Mandatory fields nested in a filled conditional section
  are violations when empty (the parent's value shows the condition applies).

- D3 **Decided (human 2026-11-25, Q168): Q167, Q169 and Q170 are tasks of this package** (the data format stays; the faults are in
  our SHACL writer). Size stays M; if the diff passes ~800 lines, split the Q167 import round trip into a follow-up.

## Human steps
None.

## Result
Done 2026-11-25. Validator, list issues, API (`Issue.level`, `issues=` filter) and frontend use `violation` | `warning`.
`ShaclProfileWriter` splits each field into its cardinality shape and value shapes (`_value_shapes`, `_value_shape`); the import
merges them back (`ValueShapes` in `shacl_fields.py`, also with the value shape first, unmatched ones reported).
`RecordExportService._severity` reads `sh:detail` (Q169); Q170 needed no code change. Tests: `core/tests_severity.py`.
Open: Q171 (KuR seed file layout, a seed change to announce), Q172 (sections in outside validators; URI fields with parts).
Glossary: violation = "needs attention / bitte prüfen", warning = "note / Hinweis", in the form and in the check.

## Review
2026-11-26, reviewer Claude Opus 5.5 (batch review of queue lines 1–3, diff `reviewed..ae3220f`).
- Finding F1 (fixed): the SHACL import took a **qualified intermediate step** (two unnamed steps on one property, told apart by
  class; their `sh:node` sits in `sh:qualifiedValueShape`) for a value shape, reported both as unsupported and dropped their
  fields. Passed at the tag `reviewed`, failed after this package. Fix: `ShaclFields.value_shapes` reads `sh:node` from the
  qualified value shape too (`importers/shacl_fields.py:89`). Test: `tests_profile_roundtrip.py::
  test_round_trip_keeps_qualified_intermediate_steps` (fails on the old code).
- Levels: `issue()` and `_severity` (Q169) give one level per table row (`tests_severity.py`, one test per row); the per-row tests
  stand in for new `tests_audit.py` matrix entries (check 12).
- Seams looked at: `StoredIssue`/`Issue.level` readers (records list filter, `issue-badges.tsx`, `completeness-check.tsx`,
  `field-shell.tsx`), `ShaclProfileWriter._counts` (severity moved there), `ShaclProfileMapper._property_shape` (`extra`).
- Verdict: **pass** after the fix.
