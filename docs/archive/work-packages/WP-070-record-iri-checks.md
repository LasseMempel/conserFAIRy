# WP-070: Record IRI input checks (Q45)

Status: done

Tier: strong+review   ·   Depends on: WP-024, WP-025   ·   Size: S

## Goal
IRIs entered in records are checked on input (ADR-0018): concept and reference `uri` values with whitespace or IRI-excluded characters
are structure errors (save refused, 422), `uri` fields get a `value.format` warning like dates. The identifier-suggestion SQL gets a
documented status (Q45 b).

## Background
Found in the review of WP-024/025: `format: uri` in the JSON Schema is an annotation, so `http://a b` is stored; the form already flags
such values, the backend does not. The export writes them as dirty data.

## Read first
`docs/adr/0018-user-input-and-output-encoding.md`; `docs/adr/0021-free-text-concept-values.md`; `backend/core/services/record_validation.py`
(structure errors, `value.format` for dates); `backend/core/services/profile_schema.py` (`format: uri`); `backend/core/schemas/fields.py`
(`HttpUri`); `backend/core/services/records.py` (`identifiers`); `frontend/src/components/record-form/validation.ts`.

## Tasks
1. One IRI check (`core/schemas/fields.py` or next to `HttpUri`, reused, not duplicated): absolute IRI with scheme, no whitespace, no
   characters excluded by RFC 3987 (`<>"{}|\^\``, controls), length cap as for `HttpUri`.
2. `RecordValidator`: concept `uri` (picked and manual) and reference `uri` failing the check → structure error with JSON pointer (422);
   `uri` fields → `value.format` warning (stored issue), value kept.
3. Frontend `validation.ts`: same rule for the structure part so the form and the API agree (the form already marks the field).
4. Q45 b as decided (G2); if documented: one line in `docs/adr/0018…` § Consequences or AGENTS.md backend conventions.
5. Existing stored records are not migrated; `revalidate` (re-pin) reports them like any other structure error.

## Acceptance criteria
- `PUT …/records/{id}` with concept `{"uri": "http://a b"}` → 422 with the field pointer; with a `uri` field `http://a b` → 200 and a `value.format` issue.
- Valid IRIs incl. non-ASCII (`https://example.org/Ä`) pass.
- Frontend and backend reject the same sample set (shared test table).

## Tests required
`tests_records.py`: table of good/bad IRIs for concept, reference and `uri` field; vitest for `validation.ts` with the same table.

## Out of scope
Dereferencing or checking that an IRI exists; normalising IRIs; IRIs in vocabularies/ontologies (already `HttpUri`).

## Review focus
That the check is one function used everywhere; no IRI is built by string concatenation in the export.

## Decisions (human, 2026-11-10: as recommended; G2 = documented exception)
- **G1 (Q45 a):** reject bad concept/reference IRIs as structure errors, warn on `uri` fields. *Recommended* (as proposed in the review).
- **G2 (Q45 b):** keep the parameterized pg_trgm query in `RecordService.identifiers` and document "parameterized SQL is allowed for
  pg_trgm search helpers" as an exception. *Recommended* — it only ranks an in-memory array, no traversal, nothing string-built.
  Alternative: move it into a small `SearchService` (no behaviour change, one more class).

## Human steps
None.

## Review
2026-11-10, Claude Opus 5.5 (batch review WP-069/WP-070, diff `reviewed..HEAD`).
- Scope, acceptance criteria, docs (STATUS, CHANGELOG, AGENTS.md line for G2): ok. One rule (`IRI_PATTERN`/`is_iri` in
  `core/schemas/fields.py`), used by the schema `pattern` and the `uri` field check; no string-built IRIs in the diff.
- **F1 (fixed)** `backend/core/schemas/fields.py:56`: Python and JS read the pattern differently, so form and API disagreed. Python's `$`
  matches before a trailing newline, so `{"uri": "https://example.org/x\n"}` passed the backend structure check (stored, then written into
  Turtle); `\s` differs (U+FEFF passed the backend, the form blocked it; U+0085). Fix: whitespace listed explicitly (incl. C1 controls,
  NBSP, U+FEFF), end anchor `(?![\s\S])`; four samples added to `iri-samples.json` (backend tests fail on the old pattern);
  `SCHEMA_VERSION` 4 so cached schemas are refetched.

Verdict: **pass** (after F1).
