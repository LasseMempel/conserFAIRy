# WP-135: Record pages per class, pick existing

Status: ready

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
