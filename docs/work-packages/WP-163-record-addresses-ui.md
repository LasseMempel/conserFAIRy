# WP-163: Record addresses (UI)

Status: draft

Tier: strong   ·   Depends on: WP-141   ·   Size: S (one commit series)

## Goal
The record editor follows an address change (the page moves to the new address), offers "Create a corrected record" when a released
record's identifier changed, and deprecated records show "Replaced by …" and are hidden from the list by default. Split from WP-141.

## Read first
`docs/work-packages/WP-141-record-addresses-api.md` § Tasks, Decisions; `frontend/src/components/records/record-editor.tsx`;
`frontend/src/components/records/record-list.tsx`; `frontend/src/components/resources/deprecate-resource-dialog.tsx`;
`frontend/src/hooks/use-records.ts`; `frontend/src/components/profile-editor/` (the word input of the class form settings);
`docs/design/ui-glossary.md`.

## Seams
- Query cache: after a rename the old address's query is removed and the new one set; the parent's linked lists are invalidated.
- Browser drafts (ADR-0024) keyed by address move with the record.
- `record.address_released` comes from the server (ADR-0027); `record-versions.test.tsx`.

## Tasks
1. After save, navigate to the returned `id` when it differs (replace history entry); move the stored draft key.
2. On 409 `record.address_released`: a dialog "This record is published; its address cannot change" with "Create a corrected record"
   (calls `replace`, then opens the new record) or "Keep the old address" (restores the identifier).
3. Deprecated record page: read-only, a notice "Replaced by <name>" linking to it; record list filter "Show replaced records".
4. Form designer: hint under the word that existing records keep their addresses (WP-141 D4).
5. i18n de + en, glossary; tier-1 no-technical-text test; `docs/STATUS.md` (Record pages line), `CHANGELOG.md`.

## Acceptance criteria
- Changing the identifier of an unreleased record and saving shows the record at its new address.
- On a released record the dialog appears; "Create a corrected record" opens the new record and the old one says "Replaced by".
- The list hides the old record until "Show replaced records" is on.

## Tests required
vitest: navigation after rename, dialog both choices, deprecated page read-only with link, list filter, no-technical-text.

## Out of scope
Backend (WP-141).

## Decisions
none

## Human steps
none

## Result
