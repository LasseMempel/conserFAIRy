# WP-077: Importer hardening

Status: review

Tier: strong+review   ·   Depends on: WP-014, WP-016   ·   Size: S (one commit series)

## Goal
Hostile or broken files end in a readable 422, never an HTTP 500; a profile's root class is always an IRI; labels cannot carry
invisible direction or zero-width characters that make one term look like another.

## Read first
`docs/audit/2026-11/01-cross-cutting-correctness.md` § AUDIT-11 and the Low table (rows AUDIT-9, AUDIT-10);
`docs/audit/2026-11/02-security.md` § Low (rows S-8, S-12); `docs/adr/0018-user-input-and-output-encoding.md`;
`backend/core/services/importers/rdf.py` (`RdfReader`); `backend/core/services/importers/shacl.py` (`ShaclProfileMapper`, `sh:in` lists);
`backend/core/services/profiles.py` (`ProfileService.create`); `backend/core/schemas/fields.py` (`clean_text`);
`backend/core/tests_audit.py` (AUDIT-9, 10, 11 markers).

## Seams
- `clean_text` is used by every `SafeText`/`ShortText` field: resource data, project title/description, profile labels, record text
  values, scheme metadata. A stricter rule applies to all writes, not only imports → test one non-import write (project title) too.
- Edition imports (WP-098, `importers/edition.py`) use the same reader and mapper → covered by the reader tests, no own change.
- Existing stored rows are not re-validated (no production data yet; D2).
- The root-class check also guards `ProfileService.derive` (copies `root_class` from a release) → existing values are IRIs; no test needed beyond create.

## Tasks
1. `RdfReader`: catch `RecursionError` with `ValueError` while parsing (JSON-LD nesting), → `Invalid` with the same message as other
   unreadable files (AUDIT-9).
2. `ShaclProfileMapper`: a `sh:in` list with an `rdf:rest` cycle or a broken list adds an error to `errors` (strict import refuses
   with 422), never raises (AUDIT-10).
3. Root class: the mapper requires a `URIRef` for `sh:targetClass`; `ProfileService.create` validates `root_class` as `HttpUri` (AUDIT-11).
4. `clean_text`: reject bidirectional controls (U+202A–U+202E, U+2066–U+2069) and invisible format characters (Unicode category `Cf`)
   except ZWJ/ZWNJ (U+200C, U+200D) and soft hyphen (U+00AD) (D1); message names the problem in plain words (code added by WP-078).
5. Remove the `@audit(9)`, `@audit(10)`, `@audit(11)` markers; the tests stay and pass.

## Acceptance criteria
- A JSON-LD file nested 5 000 levels deep → 422 "could not be read", no 500 (test).
- A SHACL file with a cyclic `sh:in` list → 422 with the error in the report (test).
- `sh:targetClass "not an iri"` → 422 in dry run and import (test).
- A label `"A‮evil"` or with U+200B → 422 on import and on `PATCH /projects/{slug}` title; `"Stra­ße"` and ZWNJ pass (tests).

## Tests required
The three audit tests without markers; `clean_text` unit tests (rejected and allowed characters); one import test per new error;
no new endpoint (no permission tests).

## Out of scope
Error codes and translated texts (WP-078); size and time limits (WP-080); re-checking stored data.

## Review focus
`RecursionError` caught only around parsing (not around our own code); `Cf` allow-list complete for German/English text.

## Decisions
Decided (human, 2026-11-13), as recommended:
- D1 Invisible characters are **rejected** (422, strict like Q27), not stripped; ZWJ/ZWNJ and soft hyphen are allowed.
- D2 Stored data: no migration or re-check (no production data yet).

## Human steps
None.
