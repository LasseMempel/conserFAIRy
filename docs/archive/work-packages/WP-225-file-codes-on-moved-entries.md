# WP-225: Keep the file's codes when entries move to conserFAIRy addresses

Status: done

Tier: strong+review   ·   Depends on: WP-219, WP-222   ·   Size: M (one commit series; estimate ~300 production + ~350 test lines)
<!-- +review: changes the import endpoints, `core/services/importers/` and resource writes (AGENTS.md § Security-sensitive areas). -->

## Goal
An entry that moves to a conserFAIRy address keeps the code the file gave it (`skos:notation`, e.g. `a-1`) as its stored code,
while its address uses the minted notation (Q183 (d), ADR-0011 amended, human 2026-11-26). The import dialog offers to drop the
file's codes instead ("use conserFAIRy codes too"), and the check names codes that are repeated or unusual. Stored codes are fixed
like every other code and unique per project (Q184 (d)), so the vocabulary CSV keeps the code as its key.

## Read first
`docs/adr/0011-project-metadata-and-derived-properties.md` § Decision (derived properties, immutable); `docs/archive/decided-questions.md`
Q183, Q184; `backend/core/services/importers/addresses.py`; `backend/core/services/resources.py` (`_local_id`, `update`, `clean_batch`);
`backend/core/services/identifiers.py` (`LEGACY`, `NotationGenerator.validate`, `claim`, `batch`); `backend/core/schemas/imports.py` (`addresses_field`);
`frontend/src/components/imports/addresses-question.tsx`, `import-mode.ts`, `new-addresses.tsx`; `frontend/src/lib/resources.ts`
(`notationOf`, already "stored code, else local id").

## Seams
- `clean_batch` / `bulk_create` (every importer): `core/tests_import_addresses.py`, `core/tests_vocabulary_import.py`,
  `core/tests_ontology_import.py`.
- `ResourceService.update` code check (every resource edit): `core/tests_resources.py`.
- `NotationGenerator.claim` / `batch` (every create and import): `core/tests_identifiers.py`.
- Readers of a stored code, unchanged: `exporters/vocabulary.py` (`notation`), `sources/internal.py`, browser `notationOf`;
  `core/tests_vocabulary_export.py` gets a moved-entry case.
- Import payload (`codes`) and dialog: `import-flow.test.tsx`; `openapi/app.json` (`make api-check`).

## Tasks
1. `clean_batch` drops `data.notation` only where it equals the local id; a different stored code is kept on entries with a
   minted local id too (today only on kept URIs). Valid code = `SafeText`, as the field already validates; no notation pattern.
   Codes are unique per project (Q184 (d)): a code that two or more entries of the file share is stored on none of them (they
   show their local id), and no stored code may equal another entry's local id.
2. Minting avoids stored codes: `NotationGenerator.claim` and `batch` never return a notation that is a stored code in the
   project or batch. `update` refuses any change of a stored code (`resource.notation_fixed`), on kept URIs as well (closes the gap where those
   codes are editable today). `_local_id` (API creates) is unchanged: a created entry has no code apart from its notation.
3. Import payload `codes: "file" | "conserfairy"` (D1), only with `addresses: "conserfairy"`, default `file`, refused otherwise
   with a coded error (de + en). `conserfairy` drops the file's codes of moved entries before storing.
4. Report `codes`: counts of entries with a kept file code, samples of codes not stored because they repeat (`repeated`) and of
   codes with characters outside `identifiers.LEGACY` (`unusual`), with `_total`; for every import that stores file codes, kept
   addresses included. The check shows one plain line when either is non-zero.
5. Dialog: under "Give everything conserFAIRy addresses" a second choice "Keep the file's codes (recommended)" / "Use conserFAIRy
   codes too", shown only for that answer, reset with it; the check line from Task 4 recommends the second when codes repeat.
   The "New addresses" CSV gets a third column `file_code` when codes were kept. i18n de + en; glossary: "code" exists.
6. pytest: moved vocabulary keeps `a-1` as code, exports `skos:notation "a-1"` and the address with the minted notation;
   `codes=conserfairy` exports the minted one; repeated codes are stored on none of their entries and reported, for kept and moved
   addresses; minting skips a stored code; unusual codes are reported; `update` refuses a changed stored code on
   a moved entry and on a kept URI; `codes` refused without `addresses=conserfairy`; permission tests of the import endpoints
   unchanged. vitest: choice shown and reset, payload, check line, CSV column.
7. `docs/STATUS.md` (Imports line), `CHANGELOG.md`.

## Acceptance criteria
- After a default "continue my own work" import of a thesaurus with codes, the concept table shows the file's codes and the
  addresses use minted notations; no code can be changed afterwards.

## Tests required
As in Task 6.

## Out of scope
CSV import (its codes follow the same rule when it comes); a later "redo all codes" (ADR-0002 staging, not built); readable addresses
from file codes (option (b) of Q183, not chosen).

## Decisions
- D1 (Task 3, human 2026-11-26): a separate field `codes` next to `addresses` (each field one meaning; callers without it get
  the default `file`). The uniqueness rule (Q184) covers repeated codes; `codes` is for dropping unique but meaningless ones.

## Human steps
None.

## Result
- `core/services/file_codes.py` (`FileCodes.clean` in `clean_batch`, `FileCodes.keep` in `update`); `ResourceService.codes` holds
  the report part of the last `clean_batch`. The repeated rule also counts codes of project entries outside the batch (an
  edition's removed entries keep theirs).
- `NotationGenerator.taken` (local id or stored code); `batch(count, reserved)` gets the file's codes from `AddressMove`.
- The report names a moved entry's code `file_code` (not `code`: that report key already means a warning's kind), the same
  name as the CSV column. `codes` exists on vocabulary imports only (data models have no codes).
- Tests: `core/tests_file_codes.py` (new), a moved-entry case in `core/tests_vocabulary_export.py`; vitest in
  `import-flow.test.tsx`, `new-addresses.test.tsx`. No test deleted or rewritten.

## Review
2026-11-26, reviewer Claude (fresh session). Diff `reviewed..HEAD` (batches "Move to conserFAIRy addresses" and "Namespaces of any scheme"); `make tested` confirms the batch-end run covers HEAD.
- Seams looked at: `FileCodes.clean` in `clean_batch` (new imports and `EditionWriter.apply`, `fresh=False`: removed entries
  keep their codes in `_outside`); `FileCodes.keep` in `ResourceService.update` (forms send the stored code back through `rest`,
  `resource-form.ts` never shows it, so a normal save passes); `NotationGenerator.taken` in `generate` and `claim`, `batch` with the
  file's codes reserved; `_store` writes the `codes` report and `file_code` per move after `bulk_create`. No concurrent writer:
  codes are only written by imports into a new project, and are fixed afterwards.
- Output: the CSV escapes formula starts and quotes (`lib/csv.ts`, tested); codes render as text.
- Findings: none. Verdict: **pass**.
