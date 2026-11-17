# WP-163: Record addresses (UI)

Status: done   <!-- ready set by the human 2026-11-17 ("approved to all", Things 3 prepare) -->

Tier: strong   ·   Depends on: WP-141   ·   Size: S (one commit series)

## Goal
The record editor follows an address change (the page moves to the new address), offers "Create a corrected record" when a released
record's identifier changed, and deprecated records show "Replaced by …" and are hidden from the list by default. Split from WP-141.

## Read first
`docs/work-packages/WP-141-record-addresses-api.md` § Tasks, Decisions; `frontend/src/components/records/record-editor.tsx`;
`frontend/src/components/records/record-list.tsx`; `frontend/src/components/resources/deprecate-resource-dialog.tsx`;
`frontend/src/hooks/use-records.ts`; `docs/design/ui-glossary.md`.

## Seams
- `record-editor.tsx` (224 lines, `EditorBody` about 114): the rename/replace flow goes into a hook (`use-record-address.ts` or
  `use-records.ts`) and the dialog into its own component; `EditorBody` gains no logic.
- Query cache: after a rename the old address's query is removed and the new one set; the parent's linked lists are invalidated.
- Browser drafts (ADR-0024) keyed by address move with the record.
- `record.address_released` comes from the server (ADR-0027); `record-versions.test.tsx`.

## Tasks
1. After save, navigate to the returned `id` when it differs (replace history entry); move the stored draft key.
2. On 409 `record.address_released`: a dialog "This record is published; its address cannot change" with "Create a corrected record"
   (calls `replace`, then opens the new record) or "Keep the old address" (restores the identifier).
3. Deprecated record page: read-only, a notice "Replaced by <name>" linking to it; record list filter "Show replaced records".
4. i18n de + en; glossary row "replaced" (de "ersetzt") for a deprecated record with `replaced_by`; tier-1 no-technical-text test; `docs/STATUS.md` (Record pages line), `CHANGELOG.md`.

## Acceptance criteria
- Changing the identifier of an unreleased record and saving shows the record at its new address.
- On a released record the dialog appears; "Create a corrected record" opens the new record and the old one says "Replaced by".
- The list hides the old record until "Show replaced records" is on.

## Tests required
vitest: navigation after rename, dialog both choices, deprecated page read-only with link, list filter, no-technical-text.

## Out of scope
Backend (WP-141).

## Decisions
Decided by the human 2026-11-17 (Things 3 prepare): D1: records are deprecated only by `replace`, so they always have a
successor: "Show replaced records" and "Replaced by …" use the glossary word "replaced", added here. Entries deprecated without
`replaced_by` are "no longer in use" (WP-128 D4).

## Human steps
none

## Result
- `useRecordAddress` (`hooks/use-record-address.ts`) holds the flow: `follow` after every save (also the first one of a new record),
  `refuse` on 409 `record.address_released`, `correct` (`replace`, then opens the new record as a new history entry), `keep`.
  The dialog is `AddressDialog`; closing it keeps the old address.
- The frontend does not know the class form's identifier field (`PinnedClassForm` has none), so "Keep the old address" puts back
  every changed value that gives the wanted id (`keepIdentifier`, `normaliseId` mirrors the backend). Exposing `identifier_field`
  on the pinned class forms would make this exact; noted in the report, not done (backend, `+review`).
- Draft key: after a save the form is clean, so the draft is cleared and the new address starts without one; after `correct` the
  old record's draft is cleared.
- The list marks replaced rows with a "Replaced" badge; `useRecords` lost its unused `type` parameter.
