# WP-169: Pinned class forms name their identifier field

Status: draft

Tier: cheap+review   ·   Depends on: WP-163   ·   Size: S (one commit series)

## Goal
`PinnedClassForm` carries `identifier_field`, so "Keep the old address" (WP-163) puts back exactly that field's saved value, and the
frontend copy of `RecordAddress.normalise` (`normaliseId`) is deleted.

## Read first
`docs/work-packages/WP-163-record-addresses-ui.md` § Result; `backend/core/schemas/projects.py` (`PinnedClassForm`);
`backend/core/services/record_forms.py` (the dict built for pinned class forms, line ~78); `backend/core/services/record_addresses.py`
(`RecordAddress.identifier`); `frontend/src/lib/record-address.ts`; `frontend/src/hooks/use-record-address.ts`.

## Seams
- Every reader of `PinnedRef.class_forms` in the frontend (record pages, "+ add", new-record word choice) gets one more field; none
  must break → `npm run typecheck` and their existing tests.
- `make api-check`: the generated client changes (`src/api/app/`).

## Tasks
1. `PinnedClassForm.identifier_field: str | None` (record key path, `/`-joined, as stored in the profile); `record_forms.py` fills it.
2. `make api` (regenerate the client), `make api-check`.
3. `lib/record-address.ts`: `keepIdentifier(data, saved, keyPath)` copies the value at the key path from `saved` into `data` (the whole
   value, also an object with `@value`); no key path → `data` unchanged. Delete `normaliseId` and the `wanted`-id matching.
4. `use-record-address.ts`: pass the class form's `identifier_field` (from the pinned class form of the record's word).
5. Tests: backend schema test (field present, `null` for a form without one); vitest for `keepIdentifier` (flat, nested, `@value`,
   no key path, other changed fields stay changed) and the hook flow.
6. `docs/STATUS.md` (record pages line: drop the `normaliseId` mirror sentence), `CHANGELOG.md`.

## Acceptance criteria
- A refused address change with "Keep the old address" restores only the identifier field; another field edited in the same save
  keeps its new value (today it may be reset if it normalises to the same id).
- `grep -r normaliseId frontend/src` finds nothing.

## Tests required
As task 5.

## Out of scope
Any change to how the backend builds addresses.

## Review focus
The new field is read-only output (no write path takes it from the client).

## Decisions
None.

## Human steps
None.

## Result

## Review
