# WP-135: Record pages per class, pick existing

Status: done

Tier: strong +review   ·   Depends on: WP-148   ·   Size: M (one commit series)

## Goal
Every record has its own page at its address; "New …" can start with any class form of the pinned form; a *pick existing* field
searches the project's records of its class (or creates one in a dialog); the record list shows the class of each record.

## Read first
`docs/adr/0028-records-are-things-forms-are-views.md` § 3, 4; `docs/adr/0023-plain-language-first.md`; `docs/design/ui-glossary.md`;
`frontend/src/App.tsx` (records routes); `frontend/src/components/records/record-editor.tsx`, `record-list.tsx`;
`frontend/src/components/record-form/reference-field.tsx`; `frontend/src/hooks/use-records.ts`, `use-record-editor.ts`.

## Seams
- Schema cache: one query key per class (`["record-schema", slug, class, kind]`); `records.test.tsx`.
- Drafts (`use-record-draft.ts`) keyed by address incl. `/`; `record-versions.test.tsx`.
- Links into record pages (`lib/paths.ts`, record list, completeness check) use the address path; `records.test.tsx`.
- Base-version lock (ADR-0024) unchanged for the record editor; `record-versions.test.tsx`.

## Tasks
0. API (D14): `pinned_profile.class_forms` (`uri`, `word`, `label` = class label of the data model, no code) in the project detail.
1. Routes: `records/new/:class?` (class as its word) and `records/*` (address with `/`); `RecordPage` composes.
2. Records page: `PageHeader` primary "New <default class>"; the other class forms in a secondary menu; class column in the list.
3. Record editor loads the schema of the record's class (new: of the chosen class).
4. Reference field for `reference` nesting: search box over `GET records?type=&q=`, shows names, "create new" opens the target class
   form in a dialog and picks the result; keeps manual address and identifier entry as today.
5. i18n de + en; `docs/STATUS.md`, `CHANGELOG.md`.

## Acceptance criteria
- `/p/x/records/object/INV-12-3` opens that record; `/p/x/records/new/intervention` opens the intervention form.
- Picking a person in an intervention stores `{ref: "person/…"}`; "create new" saves the person and picks it.
- Tier-1 test: no IRIs or CRM codes on the records page, the editor and the picker.

## Tests required
vitest: routes with `/` in the address, class menu, picker search/pick/create, schema per class, no-technical-text tests.

## Out of scope
Linked lists under the parent and the designer (WP-156); search across projects (WP-139); bulk table (WP-138).

## Decisions
Batch Things slice, approved by the human 2026-11-15 ("Set ready"; D1: the split into 134, 148, 155, 135, 156).
- D5 (human 2026-11-15, as recommended): page route `/p/:slug/records/<word>/<id>`.
- D9 (as recommended): picker searches only the project (`GET records?type=&q=`).
- D14 (human 2026-11-16, as recommended): the frontend had no source for the pinned form's class forms and their plain names; the
  project detail's `pinned_profile` gets `class_forms` (default first, label from the data model release, else the word); the
  endpoint change makes the tier `strong +review`.

## Human steps

## Result
Done 2026-11-16. Backend: `PinnedProfile.choices` (`core/services/record_forms.py`), `PinnedClassForm` on `PinnedRef`,
`without_code` (`core/schemas/fields.py`, also used by `word_for`). Frontend: `lib/record-classes.ts`, `new-record-menu.tsx`,
`record-table.tsx`, `issue-badges.tsx` (split from `record-list.tsx`), `record-form/record-picker.tsx`, `create-record-dialog.tsx`;
`useRecordSchemas(slug, pinned, cls)`, `useRecordSearch`, create takes `cls`. Tests: `records/record-classes.test.tsx` (new),
`tests_record_classes.py`, adjusted `records.test.tsx`, `record-form.test.tsx`, `record-drafts.test.ts`, e2e `setup.spec.ts`.
Judgement calls for the review:
- Bug found and fixed: since WP-148 `records/new` read the catch-all `*` (`p/<slug>/records/new`) as the record address.
- An empty reference field starts in "Pick a record" mode (was "Own ID"); a class form without a word is left out of the menu
  (no route); a word `new` would be shadowed by the routes (Q117).
- German "New X" is "X anlegen" (no article declension); the create dialog has no browser draft.
- The class label is read from the data model release in every project detail read (one release snapshot per request).

## Review
2026-11-16, reviewer: Claude (Opus 5.5), fresh session; diff `reviewed..7f02ac1` (checklist 1–12).
- Routes, menu, class column, picker and create dialog match the acceptance criteria; tier-1 no-technical-text tests cover the
  records page, the editor and the picker. The project detail endpoint change (D14) keeps the permission behaviour of `get_project`;
  class labels come from the data model release the pinned profile names, the same exposure as the profile's own field labels.
- Seams looked at: schema query key per class (`useRecordSchemas`), drafts keyed `new:<word>` / address, `recordExportUrl` (segments
  encoded), generated client path encoding (`%2F`, decoded by gunicorn; nginx passes the raw URI), base-version lock unchanged.
- Finding 1 (fixed, small): a picked record that cannot be loaded (e.g. a restored draft whose target is gone) showed "Loading…"
  forever. `Picked` now shows its address with "Change"; test `names a picked record that cannot be loaded by its address…` fails on
  the old code.
Verdict: **pass** (after the fix).
