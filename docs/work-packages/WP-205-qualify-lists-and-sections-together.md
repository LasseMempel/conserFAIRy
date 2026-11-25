# WP-205: A linked list and a section on the same property are told apart in SHACL

Status: done

Tier: strong   ·   Depends on: -   ·   Size: S (one commit series)

## Goal
A form whose linked list and section (or reference) start with the same property exports SHACL in which each of them carries its
own `sh:qualifiedValueShape`, so a complete record conforms (Q161). Today `ProfileTree` decides "qualified" separately in the data
tree (`root`) and the list tree (`list_root`); the two steps then come out unqualified and the list's `sh:class` also applies to the
section's values. Violations never block (ADR-0010), so no data is lost today: the SHACL report and external validators wrongly
flag complete records.

## Read first
`docs/open-questions.md` § Q161; `backend/core/services/profile_tree.py` (`ProfileTree.__init__`, `_assign_keys`, `list_key`);
`backend/core/services/exporters/shacl.py` (`write`, the cardinality/qualified part around `SH.qualifiedValueShape`);
`backend/core/services/record_export.py` (qualified siblings, around `SH.qualifiedValueShape`); `backend/core/tests_profile_tree_keys.py`.

## Seams
- Record data keys: a section step that shares its property with a list gets the `@Class` suffix (`^betrifftObjekt@…`). Only forms
  with such a pair change; stored records of those forms are not migrated (dev, reset). The KuR seed has no such pair (WP-182 uses
  `kur:geplantesObjekt`), so `src/test/fixtures/record-schemas.json` and the example project stay unchanged:
  `core/tests_record_fixture.py` proves it.
- The list's own key (`list_key`) is not stored in record data and does not change: `linked` views, WP-155 readers.
- SHACL import (`importers/shacl.py`) already reads `sh:qualifiedValueShape`: a round trip test in `core/tests_profiles.py`.
- `record_export.py` picks the child by the source shape's qualified class: covered by the conformance test below.

## Tasks
1. `ProfileTree`: count the sibling steps of the matching node in the other tree when deciding `qualified` (both directions, at
   every level the two trees share a step); keys are still assigned per tree. Keep `_assign_keys` within the size limits.
2. Tests in `core/tests_profile_tree_keys.py` (keys of a list + section pair; a form without a pair unchanged) and
   `core/tests_exports.py` (SHACL: both steps qualified; a complete record of such a form conforms in the SHACL report; SHACL
   export → import keeps both fields).
3. Q161 to `docs/archive/decided-questions.md`; `docs/STATUS.md` (Profiles line, only if a rule remains), `CHANGELOG.md`.

## Acceptance criteria
- A form with the list `^kur:betrifftObjekt` → Erhaltungskonzept and the section `^kur:betrifftObjekt` → KonservatorischeBedingungen
  exports two qualified property shapes; a complete record conforms.
- Forms without such a pair export byte-identical SHACL (the KuR form's export is unchanged).

## Tests required
pytest as in Tasks 2; `core/tests_record_fixture.py` stays green without regenerating the fixture.

## Out of scope
A designer warning for such pairs (not needed once the export is right, D1). Reverting the WP-182 seed workaround (D2). Other
writer/validator disagreements (WP-076).

## Decisions
- D1 **Fix the export, or forbid the pair in the form designer?** **Decided (human 2026-11-24): fix the export** (option A): one big
  form over the whole data model must stay possible next to forms for single classes, so the pair is legitimate.
- D2 **KuR seed:** keep `kur:geplantesObjekt` for the conservation concept. **Recommendation: keep** (it is a meaningful own
  relation; no seed change). **Decided (human 2026-11-24): keep.**

## Human steps
None.

## Result
- `ProfileTree._assign_keys(node, other)` counts the step ids of both trees' sibling nodes when deciding `qualified`; keys are
  still assigned per tree. The KuR form's keys and qualification are unchanged (compared before/after on `kur-shapes.ttl`).
- Tests: `core/tests_profile_tree_keys.py` (pair qualified, `^about@Cond`; list or section alone unqualified);
  `core/tests_exports.py` (both qualified shapes in SHACL; a complete record conforms; SHACL round trip keeps list, section and its
  field). The round trip test calls `ShaclProfileMapper` directly, since `reimport` also asserts no notes and plain text fields
  without a datatype give one.
- STATUS unchanged (the rule is in the `profile_tree.py` docstring).
