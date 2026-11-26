# WP-222: The addresses question in the import dialog

Status: done

Tier: strong   ·   Depends on: WP-219   ·   Size: S (one commit series)

## Goal
After "continue my own work", the import dialog asks whether to keep the file's addresses or give everything conserFAIRy
addresses (WP-219), shows the file's namespace as an example, and the import report lists old address → new one with a CSV
download.

## Read first
`frontend/src/components/imports/mode-questions.tsx`; `frontend/src/components/imports/import-mode.ts`;
`frontend/src/components/imports/import-flow.tsx`; `frontend/src/components/imports/report-keys.ts`;
`docs/design/ui-glossary.md` (address, namespace words); ADR-0023 index line.

## Seams
- Import flow state (`import-mode.ts`): the new answer resets when the mode changes; `import-flow.test.tsx`.
- Dry-run preview and the final import send the same payload; test.
- Report view reads `addresses` only when present (older reports have none).

## Tasks
1. A third question under "continue my own work" (radio, **default "give everything conserFAIRy addresses"**; "keep the file's
   addresses" says it is for addresses already published elsewhere and that they cannot be changed later; no placeholder
   warning, human 2026-11-26). Plain words, the namespace only in `TechnicalDetails` (Q177, human 2026-11-26: the late-move case should not occur).
2. Before importing, a plain note: "In N entries the old address is kept as "same as". You can remove it in the entry. If an entry
   later changes its meaning, check that link." (N from the dry run; i18n de + en.)
3. Payload `addresses` from the answer; report section "New addresses" (table old → new, CSV download, built in the browser from
   the report, no new endpoint).
4. i18n de + en; glossary entry if a new word is needed.
5. vitest: question shown only for "continue", default conserFAIRy; the note with N; payload; report table and download; no-technical-text test of the question.
   `docs/STATUS.md` only if a rule changes; `CHANGELOG.md`.

## Acceptance criteria
- Choosing "conserFAIRy addresses" sends `addresses: "conserfairy"`; the report shows the mapping and downloads it as CSV.

## Tests required
As in Task 5.

## Out of scope
Backend (WP-219); the on-edit match check (WP-207).

## Decisions
None.

## Human steps
None.

## Result
Done 2026-11-26. Question in `addresses-question.tsx`, note and "New addresses" in `new-addresses.tsx`, CSV in `lib/csv.ts`.
The mapping is shown after the real import only: a dry run mints notations that the import does not keep, so its table would
be wrong. Q183 (the file's own notation is lost on a move) stays open; it changes backend only (WP-219 area).
