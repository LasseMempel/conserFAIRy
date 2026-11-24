# WP-188: Class forms are named by their class (no word)

Status: done   <!-- ready set by the human 2026-11-20 ("yes" to the batch list, Prepare "Addresses and organisations") -->

Tier: strong+review   ·   Depends on: WP-186   ·   Size: M (one commit series)

## Goal
A class form is named by its class (ADR-0031 § 3): the `word` and its rules are gone; "New record" of a class form and "+ add" in
linked lists name the class; the KuR form and the example no longer carry words.

## Read first
`docs/adr/0031-one-life-cycle-for-every-address.md` § 3; `docs/domain-model.md` § Profiles and records (class form);
`backend/core/schemas/words.py`; `backend/core/schemas/projects.py` (`PinnedClassForm`); `backend/core/services/record_forms.py`;
`frontend/src/lib/record-classes.ts` (`formByWord`, `newRecordPath`); `frontend/src/pages/RecordPage.tsx`;
`backend/core/management/commands/seed_example.py`.

## Seams
- SHACL profile writer/reader (`cfy:word`) → round-trip test.
- Profile upgrades/re-pin (`services/upgrades.py`) and the designer draft (`lib/forms-draft.ts`) read words → their tests.
- Linked lists "+ add" (`lib/linked-lists.ts`, `linked-lists.tsx`) and `new-record-menu.tsx` build `records/new/<word>` → vitest.
- `RecordNames` uses the word as last fallback → class local name instead.
- `api-errors.ts` translates `profile.word_*` codes → removed with them.

## Tasks
1. Delete `word` from class forms (schema, `ProfileContent`, `PinnedClassForm`, SHACL writer/reader), `core/schemas/words.py` and
   its codes; `free_word` callers take nothing instead.
2. "New record" route: `records/new?class=<class IRI>` (URL-encoded; no parameter = default class form); `formByWord` becomes
   `formByClass`.
3. Designer: the word field (and its hint) goes from the class form settings.
4. Names: class label, else the class IRI's local name (`local_name`).
4a. New record form: an optional "Code" input (glossary: notation) inside `TechnicalDetails`, sent as `notation` on create
   (WP-186 API); empty = generated; a refusal (`resource.exists`, `resource.notation_invalid`) shows next to the input; not shown
   for existing records (their code is fixed, ADR-0031 § 2).
5. Seed change: `fixtures/build/build.py` stops writing `cfy:word`; regenerate the KuR form; `fixtures/examples/kur-example.json`
   names pages by class (`"class": "<IRI>"` instead of `"page"`); `seed_example` reads it; `make demo` loads.
6. `docs/STATUS.md`, `CHANGELOG.md`.

## Acceptance criteria
- "+ add" under an object's interventions opens the intervention form with the link preset, as before.
- A new record created with the code typed in "Code" opens at `/p/<slug>/records/<code>`; an empty input gives a generated one.
- `rg "\bword\b" backend/core/schemas backend/core/services/record_forms.py frontend/src/lib/record-classes.ts` finds no class form word.

## Tests required
SHACL round trip; profile schema without word; route and "+ add" vitest; seed_example test; names fallback; new record with
typed, taken and empty code (vitest, incl. the tier-1 no-technical-text check with the details closed).

## Out of scope
CSV columns (ADR-0030 § 2 is amended by ADR-0031; the format is written with WP-041).

## Review focus
The class IRI in the route is only matched against the pinned class forms, never rendered raw or fetched.

## Decisions
- D1 The typed notation input of the create form belongs here (human, 2026-11-20: "if it fits into WP-188, put it there").

## Human steps
None.

## Result
- Backend: `word` gone from `ClassForm`, `ProfileContent`, `PinnedClassForm`, `FormView`, `RecordNames` (fallback: class label,
  else `local_name`), SHACL writer/reader; `ProfileService.create` no longer defaults words.
- Frontend: `formByClass` + `newRecordPath(slug, cls, params)` (`?class=`); the route `records/new/:word` is gone; the designer
  lost the word field and its save-error plumbing (`saveError` in the designer context, now unused); the page settings panel is
  hidden for a page without term fields; `RecordCodeInput` (new) in `TechnicalDetails` (new prop `defaultOpen`, opened on a refusal).
- Seeds: `build.py` stops writing `cfy:word`, `wort` dropped from `kur-mapping.csv`, `kur-shapes.ttl` regenerated (only the
  `cfy:word` lines change); `kur-example.json` uses `"class"`.
- Deleted/rewritten tests: `tests_class_form_words.py` (tested the word rules, replaced behaviour); the word cases of
  `tests_profiles.py::test_class_form_rules` and `tests_error_codes_services.py` (an extra `word` key is now `validation.extra_forbidden`);
  `test_every_class_form_has_a_word`; `test_round_trip_keeps_the_word` → `test_round_trip_writes_no_word`; the designer test
  "server's message about the naming word"; KuR snapshot keyed by class local name.

## Review
2026-11-22, batch reviewer (Claude Opus 5.5), diff `reviewed..e1cb49e` (`docs/review-checklist.md`).
- Checks 1–13 pass. Review focus: the `?class=` value is only compared with `PinnedClassForm.uri` (`formByClass`), never rendered
  or fetched; `newRecordPath` builds the query with `URLSearchParams`. `RecordCodeInput` shows server messages as text only.
- Seams looked at: `exporters/shacl.py` / `importers/shacl.py` (no `cfy:word`), `record_names.py` (`_class_label` → `local_name`),
  `lib/linked-lists.ts`, `new-record-menu.tsx`, `lib/record-classes.ts`, `seed_example.py` (`class` instead of `page`).
- Deleted/rewritten tests named in the Result; the reasons hold (word rules removed).
- Seed change (Q109) as announced: `kur-shapes.ttl` regenerated by `build.py`, only `cfy:word`/`cfy:identifierField` lines go.

Verdict: **pass**.
