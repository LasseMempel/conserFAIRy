# WP-227: Relations without modes

Status: done

Tier: strong+review   ·   Depends on: WP-172   ·   Size: M (one commit series; upper end, see Out of scope)

## Goal
A field's `nesting` goes (ADR-0028 § 3, amended 2026-11-26): whether a field is a part or a relation to records follows from its
target class having a page in the form, and where a link is stored follows from its direction. Profile, API, generated record
schemas, validator, exports and the SHACL exchange read one derived rule; the KuR profile and the examples follow (seed change).

## Read first
- `docs/adr/0028-records-are-things-forms-are-views.md` § 3, § 5, § 10
- `docs/domain-model.md` § Profiles and records (field config)
- `backend/core/services/profile_tree.py` (`ProfileTree`, `has_back_reference`, `back_step`, `list_key`)
- `backend/core/schemas/profiles.py` (`ProfileField.consistent`, `ProfileContent._linked_lists`)
- `backend/core/services/importers/shacl_fields.py` (`NESTINGS`, the relation mapping), `backend/core/services/exporters/shacl.py`
  (`cfy:nesting`)
- `backend/core/services/profile_schema.py` (`ui:nesting`), `backend/core/services/record_links.py`, `backend/core/services/record_names.py`
- `frontend/src/lib/forms-draft.ts` (`setMode`, `withBackReference`), `frontend/src/components/profile-editor/relation-mode.tsx`
- `fixtures/build/build.py` (relations, `cfy:nesting`)

## The rule (D1)
With `pages` = the classes that have a class form in the profile, for an `entity` field:
- target not in `pages` → **part** (today `inline`): filled inside this record;
- target in `pages`, last step forward → **link stored here** (today `reference`): `{ref}`/`{uri}` in this record;
- target in `pages`, last step inverse → **link stored there** (today `list`): read back from the target records, which hold the
  forward field (the "back reference"); the target's page must have that field, the designer adds it (as for linked lists today).
A path never passes through a class with a page (a step to a page ends the field: its fields belong to that page); an inverse step to
a page only as the last step of a path without parts before it. Both are structure errors of the profile (`profile.path_through_page`,
`profile.inverse_link_in_part`).

## Seams
- Every reader of `nesting` (`rg nesting backend frontend/src`): `ProfileTree` (sections, lists, keys), `record_values`,
  `record_validation`, `record_links` (`ResourceLink` rows), `records.py` (link moves), `record_names`, `record_export` and
  `exporters/records` (linked lists in RDF), SHACL writer and reader, import report counts — `tests_profile_tree_keys.py`,
  `tests_record_links.py`, `tests_exports.py`, `tests_profile_roundtrip.py`, `tests_audit.py` (check 12).
- Pin and re-pin (`PinnedProfile`): a stored record whose data no longer fits gets structure findings like any changed form;
  no migration of old records (dev data is reseeded) — `tests_record_classes.py`.
- Record form (`node-field.tsx`, `schema.ts`, `linked-lists.ts`): read the derived hint instead of `ui:nesting` — `record-form.test.tsx`,
  `linked-lists.test.tsx`.
- `src/test/fixtures/record-schemas.json` is regenerated (`core/tests_record_fixture.py`).

## Tasks
1. `ProfileTree(fields, pages)`: derives the kind of each field (part / link here / link there) from `pages`; `list_key`, `back_step`,
   `has_back_reference` work on "link there" fields; every caller passes the pages of its profile or snapshot.
2. `ProfileField` without `nesting` (`profile.entity_nesting`, `profile.nesting_not_entity` go); `ProfileContent` checks the two
   structure errors of the rule and the back reference of every "link there" field.
3. Generated schemas: `ui:nesting` becomes `ui:relation` (`"part"` | `"records"`); linked lists stay under `ui:lists`.
4. SHACL: the writer drops `cfy:nesting`; the reader maps an `sh:node` to a root shape as a relation (direction from the path), any
   other `sh:node` as a part (§ 10); `cfy:nesting` in a file is ignored with a note.
5. Frontend: generated client; `relation-mode.tsx` and `FormsDraft.setMode` go; adding a relation whose path ends inverse adds the
   forward field on the target page (`withBackReference`, kept); adding a page for a class used as a part follows D2; record form
   reads `ui:relation`; field technical details show the derived kind.
6. Seeds (Q109, announced in the batch list): `build.py` writes no `cfy:nesting` (KuR profile regenerated: the two relations that
   today store the link in the target although the field runs forward now store it here, D3); `kulturerbe-formular.ttl`;
   `fixtures/examples/kur-example.json` and `kulturerbe-badduerkheim.json` follow; `domain-model.md` field config without `nesting`.

## Acceptance criteria
- A `PUT profile` with `nesting` is 422; a field through a page or an inverse link inside a part is 422 with its code.
- KuR SHACL import → export → import gives the same class forms; `make demo` and `make badduerkheim` load without findings they did
  not have before.
- A record of the object page lists its interventions (link stored there) and its institutions (link stored here) as before.

## Tests required
- `tests_profile_tree_keys.py`, `tests_profiles.py`: the three kinds from `pages`, both structure errors, missing back reference.
- SHACL round trip and import notes; `tests_record_links.py` (rows for both directions); `tests_audit.py` matrix stays equal.
- Frontend: `class-forms-designer.test.tsx` (no mode picker; inverse relation adds the forward field; D2), `record-form.test.tsx`.

## Out of scope
New record form behaviour ("+ add" / "+ link existing" everywhere: WP-228), the designer tree (WP-229, WP-230). If the package
grows past ~800 lines, split the frontend part (Task 5 without the generated client) into its own package before going on.

## Review focus
No reader keeps a stored `nesting`; the derived kind is the same in validator, schema builder, link rows and SHACL (check 12);
structure errors cannot be bypassed through import or derive.

## Decisions
- D1 **The rule above** (from ADR-0028 § 3 as amended): confirm "an inverse step to a page = the link is stored in the target,
  which needs the forward field" and the two structure errors. Alternative: an inverse relation without a forward field on the
  target stores a hidden key there (the target page would not show it). Recommendation: the rule above, as linked lists work today. **Decided 2026-11-30 (human): the rule above.**
- D2 **Adding a page for a class that is already a part somewhere** (e.g. "Time-span" filled inside an event, then given its own
  page). (a) those parts become relations to records; their inner fields move to the new page (the same field once); (b) the
  designer refuses until the parts are removed; (c) the parts become relations and their inner fields are dropped. Recommendation
  (a): nothing the author set up is lost; removing a page the other way round is refused while relations point to it. **Decided 2026-11-30 (human): (a).**
- D3 **Two KuR relations change sides** (seed change): Erhaltungsmaßnahme `hatEingriff` Eingriff and Probennahme
  `entnommeneProbe` Probe are linked lists today, so the intervention (the sample) stores which measure (sampling) it belongs to,
  although the property runs from measure to intervention. By the rule the measure (sampling) stores its interventions (samples);
  the intervention's "belongs to measure" field becomes read-back. The example data follows. Recommendation: accept; the alternative
  is to turn the two properties round in the KuR ontology (`kur-relations.csv`), which changes the data model, not just the form. **Decided 2026-11-30 (human): accept.**

## Human steps
None.

## Result
Implemented as specified (D1–D3). `ProfileTree(fields, pages)` derives `part` / `here` / `there` (`TreeNode.relation`); every reader
(schema builder, validator, link rows, names, identifier suggestions, RDF and SHACL writers, import report) uses it. `ProfileContent`
checks `profile.path_through_page`, `profile.inverse_link_in_part` and the back reference; an entity field without `target_class` is
`profile.entity_target` (the old `profile.entity_nesting` without the nesting half). The designer completes missing forward fields of
relations read back from a page on every change (not only when the relation is added). Test fixtures: the `GOOD` SHACL profile and
`documentation()` got an (empty) page for objects, so their "Objects" relation still links records. Size: about 1000 changed
hand-written lines with tests, above the ~800 of an M package; not split, since the frontend part was needed for typecheck.

## Review
2026-11-30, batch review (Claude Opus 5.5, fresh session) of `reviewed..HEAD`.
- Scope, acceptance criteria, tests: tasks 1–6 done; D1–D3 as decided. `make tested` confirms the batch-end run covers this code.
  Tests rewritten for the removed `nesting` (mode picker, `setMode`, `ui:nesting`, report keys `list`/`reference`) test replaced
  behaviour; the Result does not name them one by one (minor, accepted).
- Review focus: no reader keeps a stored `nesting` (`rg nesting` finds only the import note and tests asserting its absence).
  The kind comes from one function, `profile_tree.relation()`, via `ProfileTree(fields, pages)` in schema builder, validator
  (`FormView`), link rows, names, identifier suggestions (`records.py` `_collect`), RDF writer and SHACL writer/reader;
  `relationOf` in `profile-draft.ts` is its frontend twin. `tests_audit.py` matrix updated (check 12). Structure errors
  cannot be bypassed: SHACL import (`ProfileImportService.after_create`) and derive both go through `ProfileService.create` →
  `ProfileContent`.
- Seams looked at: `ProfileTree` callers (all pass the pages of their profile or snapshot), `RecordFit`/`ProfileFit`,
  `records/schema` ETag (release pk covers the pages), `ShaclFields._value_kind`/`_relation`/`_section`, `ShaclProfileMapper._check_lists`
  and `_report`, `FormsDraft.addForm`/`adoptParts`/`withBackReferences`, `profile-designer.tsx` (every change passes
  `withBackReferences`; the save still carries the base revision, ADR-0024), `node-field.tsx`, `linked-lists.ts`.
- Findings:
  1. `fixtures/examples/README.md:8` still described the example with "linked lists" and "picked". **Fixed** (docs only, no test).
  2. D2's "removing a page is refused while relations point to it" is not built (no remove-page action exists; a `PUT profile`
     with fewer pages turns those relations into empty parts). **Open → Q187** (with WP-229/230).
  3. `backend/core/schemas/profiles.py:250` refuses every multi-step link stored in the target records, stricter than D1's wording.
     **Open → Q188 (7)**, recommendation accept.
  4. Implementer choices (1)–(6) not yet confirmed by the human: verdicts in **Q188**, all recommended to keep; (2) with a
     follow-up for WP-230 (say why the forward field cannot be removed).
- Special cases (check 13): none added; the three kinds replace three modes.
Verdict: **pass** (finding 1 fixed; 2–4 open in Q187, Q188).
