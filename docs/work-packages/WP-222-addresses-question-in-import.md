# WP-222: The addresses question in the import dialog

Status: draft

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
1. A third question under "continue my own work" (radio, default "keep the file's addresses"), plain words, the namespace only in
   `TechnicalDetails`.
2. Payload `addresses` from the answer; report section "New addresses" (table old → new, CSV download, built in the browser from
   the report, no new endpoint).
3. i18n de + en; glossary entry if a new word is needed.
4. vitest: question shown only for "continue"; payload; report table and download; no-technical-text test of the question.
   `docs/STATUS.md` only if a rule changes; `CHANGELOG.md`.

## Acceptance criteria
- Choosing "conserFAIRy addresses" sends `addresses: "conserfairy"`; the report shows the mapping and downloads it as CSV.

## Tests required
As in Task 4.

## Out of scope
Backend (WP-219); form files (WP-223).

## Decisions
None.

## Human steps
None.

## Result
