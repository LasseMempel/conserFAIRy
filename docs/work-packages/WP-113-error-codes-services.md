# WP-113: Error codes, part 2: remaining services and the version hint

Status: ready

Tier: cheap   ·   Depends on: WP-078   ·   Size: M (one commit series)

## Goal
Every service error has a code and a translated sentence (WP-078 mechanism); "Publish version" says which format a version takes,
suggests the next number and shows a refused version at the field instead of "Something went wrong".

## Read first
`docs/adr/0027-error-codes.md` (from WP-078); `docs/audit/2026-11/03-new-user-walkthrough.md` § Medium (row W-13);
`docs/design/ui-glossary.md`; `backend/core/services/errors.py`; `backend/core/services/` files listed under Tasks;
`frontend/src/components/project/release-list.tsx` (publish dialog).

## Seams
- Body shape and frontend mapping are WP-078's; this package only adds codes → no change to `toProblem` expected.
- 409 bodies with `current` (records, profiles) keep `extra` unchanged → the merge and reload dialogs keep working (existing tests).
- Version format: `VERSION_PATTERN` is the server rule; the client hint must use the same pattern (exported in the OpenAPI schema
  or mirrored with a test comparing both).

## Tasks
1. Codes for `services/projects.py`, `memberships` (in `projects.py`/`users.py`), `releases.py`, `profiles.py`, `records.py`,
   `record_validation.py`, `record_export.py`, `sources/`, `identifiers.py`, `links.py`, `editions.py`; i18n de + en.
2. Publish dialog: format hint ("for example 1.0"), next number suggested from the latest release, client check with the server
   pattern, 422 shown at the version field.
3. Extend WP-078's key coverage test (it already greps all of `core/`).

## Acceptance criteria
- Every `raise` of a `ServiceError` subclass in `core/services/` has a code (test: grep finds none without).
- "Version 1" (space) is refused at the field with the format hint, before and after sending (test).

## Tests required
Parametrised code test per converted service; publish dialog test (hint, suggestion, field error).

## Out of scope
New error situations; changing which writes are refused.

## Decisions
None beyond WP-078 (D2 created this package).

## Human steps
None.
