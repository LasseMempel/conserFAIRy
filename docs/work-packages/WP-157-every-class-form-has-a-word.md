# WP-157: Every class form has a word

Status: done

Tier: strong +review   ·   Depends on: WP-135   ·   Size: S (one commit series)

## Goal
Every class form has a word, so every record address is `<word>/<id>` and every class form can start a record at
`records/new/<word>` (Q117). Empty words (WP-148 D6) go: they gave id-only addresses that share `records/` with fixed routes
(`new`, `schema`, `identifiers`) and class forms the "New …" menu cannot offer.

## Read first
`docs/open-questions.md` § Q117; `docs/adr/0028-records-are-things-forms-are-views.md` § 2; `docs/domain-model.md` § Class form
(the `word` line only); `backend/core/schemas/profiles.py` (`ClassFormIn` word, `ProfileContent`, `word_for`);
`backend/core/services/profiles.py` (`_default_words`); `backend/core/services/record_addresses.py`;
`frontend/src/components/records/new-record-menu.tsx`.

## Seams
- Profile content validation (`ProfileContent`): every profile write, SHACL import and release; `tests_profiles*.py`,
  `tests_profile_import*.py`.
- Default words on create and import (`_default_words`, `word_for`); `tests_record_classes.py`.
- Record addresses (`RecordAddress`, `ADDRESS_PATTERN`): record routes and creates; `tests_record_classes.py`.
- "New …" menu; `records/record-classes.test.tsx`.

## Tasks
1. `ClassFormIn.word`: required, 1–40 characters `a-z 0-9 -`, not `new` (error codes `profile.word_missing`,
   `profile.word_reserved`, ADR-0027); domain model: `word` no longer nullable.
2. `word_for` always yields a word: the label without code, else the class's local name, else `class`; `_default_words` appends
   `-2`, `-3` … while the word is taken (also for words that are reserved).
3. `RecordAddress.build` and `ADDRESS_PATTERN` require the word; the id-only branch and `RESERVED` go.
4. `NewRecordMenu` offers every class form (no filter on empty words).
5. Seeds: run `fixtures/build/build.py` and `make demo`; if the KuR profile or the example change, name it in the report (Q109).
6. `docs/STATUS.md`, `CHANGELOG.md`; move Q117 to `docs/archive/decided-questions.md`.

## Acceptance criteria
- A profile write with an empty word or the word `new` answers 422 with its code; creating a profile from two classes whose labels
  give the same word stores `object` and `object-2`.
- Every record created has an address `<word>/<id>`; an address without a word answers 404/422.
- The "New …" menu lists every class form except the default one.

## Tests required
pytest: word required/reserved (allowed and refused), default words with suffix and fallback, addresses always with a word; vitest:
menu lists every non-default class form.

## Out of scope
Editing the word in the designer (WP-156: required field there); renaming a word once records exist (addresses stay fixed).

## Decisions
- Q117 direction (human, 2026-11-16): fix empty words, own follow-up package before WP-156; dev databases are reset, no migration.
- Approved by the human 2026-11-16 ("go", all as recommended): only `new` is reserved (with a word always present, addresses have
  two segments and cannot meet `records/schema` or `records/identifiers`); fallback label without code → local name → `class`,
  suffix `-2`, `-3` … for taken words; WP-156 waits for this package.

## Human steps
Reset the dev database after this package (`make db-reset && make demo`).

## Result
Implemented 2026-11-16. `ClassForm.word` required (validated also when absent: `profile.word_missing`), `RESERVED_WORDS = {"new"}`
(`profile.word_reserved`); `word_for(label, class_uri)` never empty, `free_word` adds the suffix (cut to 40 characters);
`ADDRESS_PATTERN` requires the word, `RecordAddress.reserved` removed; menu filter removed. Tests: profile write refused for `""`
and `new`, default words `doc`/`doc-2`/local name/`class`, `free_word` cases, address pattern, id-only API paths 404/422, menu
lists every non-default class form. Permission sweep placeholder address now has a word. Seeds: `build.py` regenerates the same
graph (serialisation order only, not committed); `make demo` on the current dev DB is a no-op, the human resets it.

## Review
2026-11-16, reviewer: Claude (Opus 5.5), fresh session; diff `reviewed..7f02ac1` (checklist 1–12).
- `Word` refuses empty and reserved words with their codes; `word_for`/`free_word` always give a word, suffixes stay within 40
  characters; `ADDRESS_PATTERN` requires the word, so id-only paths answer 404/422 (tested). The menu filter is gone.
- Seams looked at: `_default_words` (create, import, start, derive), the importer's `cfy:word`, `RecordAddress.build`.
- The stale "may be empty" description of `PinnedClassForm.word` is fixed under WP-148 finding 2.
Verdict: **pass**.
