# WP-160: Picking things across projects (UI)

Status: draft   <!-- approved 2026-11-16 (decisions final); set ready when Things 2 starts -->

Tier: strong   ·   Depends on: WP-139   ·   Size: S (one commit series)

## Goal
The *pick existing* field searches this project, then the user's other documentation projects, then public ones, and accepts a
web address typed by hand; a thing from elsewhere shows the name it had when linked (ADR-0028 § 6–7, amended 2026-11-17: no
"no longer available" mark). Split from WP-139.

## Read first
`docs/adr/0028-records-are-things-forms-are-views.md` § 6–7; `docs/work-packages/WP-139-picking-things-across-projects-api.md`
§ Tasks 3–4; `frontend/src/components/record-form/record-picker.tsx`; `frontend/src/components/record-form/reference-field.tsx`;
`frontend/src/hooks/use-records.ts` (`useRecordSearch`, `useRecord`); `docs/design/ui-glossary.md`.

## Seams
- `reference-field.tsx` writes `{ref}` (own) or `{uri, label}` (elsewhere, by hand); record page read view shows both;
  `record-form.test.tsx`.
- Validation messages of a hand-typed address (`record.reference_unknown`, URI format) come from the server (ADR-0027);
  `record-picker.test.tsx`.
- Linked lists and record titles use `label` from WP-139; no change here.

## Tasks
1. `useThingSearch(slug, class, q)` over `GET /api/records/search` (generated client), debounced, min 2 characters.
2. `RecordPicker`: results in three titled groups ("In this project", "In your other projects", "Public"), each hit with project
   title and class label; picking from elsewhere stores `{uri, label}`; "Enter a web address" opens an input (http/https only,
   `lib/urls.ts` check) that stores `{uri}`; "create new" stays as today (own project only).
3. `Picked` for `{uri, label}`: the stored name and the project title; a link to its page when the address is a record of a readable
   project, else to the address (`rel="noopener noreferrer"`); nothing claims whether the address exists (human, 2026-11-17).
4. i18n de + en, glossary; tier-1 no-technical-text test (addresses only behind "Enter a web address").
5. `docs/STATUS.md` (Record pages line), `CHANGELOG.md`.

## Acceptance criteria
- Typing "Va" lists hits in the three groups in that order; picking one from another project stores `{uri, label}`.
- A hand-typed `javascript:` or relative address is refused before saving.
- A picked thing whose project became private shows its stored name and links to its address.

## Tests required
vitest: grouped results, foreign pick stores `{uri, label}`, address by hand (valid, refused), unreadable target shows the stored
name and links to the address, no-technical-text.

## Out of scope
Backend (WP-139); same-as links (WP-140); search in organisations (WP-102).

## Decisions
- D1: Uses `lib/urls.ts` (security path) only by calling its existing check. **Recommendation: no change to it**, so tier `strong`;
  if a new helper is needed there, the package becomes `+review` and says so in its Result.

- Approved by the human 2026-11-16 ("Go!", all as recommended). Moved to the start of Things 2 with WP-139.
- 2026-11-17 (human): no "no longer available" mark; the app does not guess whether an address ever existed (ADR-0028 § 7 amended).

## Human steps
none

## Result
