# WP-078: Error codes, part 1: mechanism, imports and resource validation

Status: done

Tier: strong+review   ·   Depends on: WP-014, WP-016, WP-020   ·   Size: M (one commit series)

## Goal
Service errors carry a code and parameters; the UI shows a translated plain sentence (de + en) and keeps the raw server text in
"Technical details". This package builds the mechanism and converts the import path and resource validation (shared by imports and
the coming editors, WP-111). Import dialogs say which files they take and where such files come from. The other services follow in WP-113.

## Read first
`docs/audit/2026-11/03-new-user-walkthrough.md` § High (rows W-3, W-4); `docs/adr/0023-plain-language-first.md`;
`docs/design/ui-glossary.md`; `backend/core/services/errors.py` (`ServiceError`); `backend/core/api/__init__.py` (`service_error`);
`backend/core/services/importers/` (`base.py`, `rdf.py`, `mapping.py`); `backend/core/services/resources.py` (`ResourceService.validate`, `_format`);
`frontend/src/lib/api-errors.ts` (`toProblem`), `frontend/src/components/problem-alert.tsx`.

## Seams
- Error body shape is read by every form through `toProblem` (25 components use `ProblemAlert`) → the body only **adds** keys
  (`code`, `params`, `items`); `detail`, `errors`, `field` stay, so unconverted services keep working (test: old body still renders).
- `ServiceError.extra` already carries `current` for 409s (records, profiles) → `code`/`params` must not collide with `extra` keys.
- Pydantic validator messages (`schemas/skos.py`, `owl.py`, `fields.py`: 18 `raise ValueError`) reach users through
  `ResourceService.validate` on import and, later, editing → they get codes here (one `CodedValueError` carrying code + params).
- Request validation by Ninja (`detail: [{type, loc, msg, ctx}]`) is a second error shape → map the common pydantic `type`s
  (`missing`, `string_too_long`, `string_pattern_mismatch`, `value_error` with our code) in `toProblem`.
- Params contain user content (labels, file names) → rendered as text by React through i18next interpolation, never as HTML (ADR-0018);
  test with a label containing `<b>`.
- Import report `errors`/`warnings` lists (dry run, `import_report`) are stored for frozen imports → stored reports keep old strings;
  the UI falls back to the raw text when an item has no code.
- OpenAPI schema and the generated client change (`make api`).

## Tasks
1. ADR-0027 "Error codes" (draft with this package, D1): code = dotted lower-case id (`import.file_type`, `skos.pref_label_twice`),
   params = JSON-safe values, English `detail` stays for API clients and "Technical details"; one code per message class.
2. `ServiceError(code=…, params=…)`; `service_error` adds `code`, `params`, and `items: [{code, params, text}]` for listed errors.
   `CodedValueError(ValueError)` for schema validators; `ResourceService.validate` and the importers turn them into items.
3. Convert: `importers/rdf.py`, `base.py`, `mapping.py`, `skos.py`, `owl.py`, `shacl.py`, `profile.py`, `ontology.py`, `edition.py`;
   `services/resources.py`, `schemes.py`; schema validators in `schemas/fields.py`, `skos.py`, `owl.py`.
4. Frontend: `toProblem` resolves `code` → `t("errors.<code>", params)`, unknown codes → generic sentence; `ProblemAlert` shows the
   raw `detail`/item text only inside `TechnicalDetails`. i18n de + en for every code.
5. Import dialogs (W-4): `accept` on file inputs per kind; one sentence on what such a file is and who produces it (glossary words);
   license "unknown" translated.
6. Test that every code raised in `core/` (grep of `code="…"` and `CodedValueError("…"`) has an `errors.*` key in `de.json` and `en.json`.

## Acceptance criteria
- Importing a vocabulary with two German preferred labels on one concept shows in German "Der Begriff „Riss“ hat zwei
  Hauptbezeichnungen auf Deutsch" (wording per glossary); the IRI appears only under "Technical details" (test).
- Uploading a CSV to the vocabulary import: the file chooser offers `.ttl, .jsonld, .rdf, .xml, .owl` only; forcing one shows a
  translated "file type" sentence (test).
- An unconverted service error (e.g. from `releases.py`) still shows its message as before (test).
- No `http`/CURIE in the default view of an import error (no-technical-text test on the import report).

## Tests required
Backend: error body with code/params/items; each converted importer error has its code (parametrised); `CodedValueError` through
`ResourceService.validate`. Frontend: `toProblem` with code, without code, Ninja validation shape; `ProblemAlert` technical panel;
i18n key coverage test; interpolation escapes HTML.

## Out of scope
Codes for projects, members, releases, profiles, records, sources (WP-113); "Publish version" hint (WP-113); CSV import (WP-030).

## Review focus
Params never rendered as HTML; no error message lost when an item has no code; OpenAPI change regenerated, not hand-edited.

## Decisions
Decided (human, 2026-11-13), as recommended:
- D1 New **ADR-0027** for the error contract (the old row named ADR-0025, which is now the URI/version ADR).
- D2 Split: this package = mechanism + imports + resource validation; **WP-113** = the remaining services and the publish hint,
  also in batch B′ (one package would be about 1 500 lines).
- D3 English `detail` stays in the body (API clients, logs, technical details); the UI never shows it outside "Technical details".
- D4 W-4 "I have a list of terms": a sentence that CSV import comes later, **no link** until WP-030/111 exist.

## Human steps
None.

## Review
2026-11-13 · Claude Opus 5.5 (fresh session), batch B′ review per `docs/review-checklist.md` on `reviewed..HEAD`; `make tested` confirms the batch-end run.
- Scope and criteria: ADR-0027, `ServiceError.body()` only adds `code`, `params`, `items` (`extra` may not use body keys,
  `services/errors.py:62`); `CodedValueError` as `PydanticCustomError`, so codes reach both service items and ninja request
  validation. Criteria covered in `import-flow.test.tsx` (German duplicate preferred term, `accept`, file type sentence, no web address
  outside technical details), `api-errors.test.ts` (uncoded body unchanged, validation shape), `tests_error_codes.py` (codes per
  importer, key coverage in de + en by grep of `core/`).
- Review focus: params reach the page only as i18next interpolation into React text nodes (`escapeValue: false`, React escapes);
  the `<b>` test passes as literal text; no `dangerouslySetInnerHTML` outside `components/ui`. No message lost: unknown code →
  generic sentence with the English `detail` in technical details; an item without code shows its text. OpenAPI regenerated
  (`make api-check` part of the batch run).
- Seams looked at: `toProblem` readers (`ProblemAlert`, field errors via `withoutFields`), stored frozen-import reports (fallback to
  raw text), 409 `current`/`report` extras in records and profiles.
- Verdict: **pass**.
