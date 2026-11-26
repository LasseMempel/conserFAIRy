# WP-221: One rule for which local ids are full addresses

Status: done

Tier: strong+review   ·   Depends on: -   ·   Size: S (one commit series)
<!-- +review: changes importers/base.py and links.py (AGENTS.md § Security-sensitive areas). -->

## Goal
Server and browser agree on which stored local ids are full addresses (kept original URIs) and which are notations: any
`scheme:` per RFC 3986 on both sides (Q180). A `tag:` element is then foreign in the browser *and* on the server.

## Read first
`docs/adr/0032-own-and-foreign-by-namespace.md` § Decision 2; `backend/core/services/identifiers.py` (`is_absolute_uri`,
`is_valid_iri`, `UriBuilder.is_own`); `backend/core/services/projects.py` (`KEPT_URI`, `_changes_owner`);
`frontend/src/lib/resources.ts` (`isAbsoluteId`, `isForeign`); `docs/open-questions.md` Q180.

## Seams
- Every caller of `is_absolute_uri` (exporters `records`, `shacl`, `vocabulary`; `importers/base.py`; `links.py`; `releases.py`;
  `resources.py`; `sources/internal.py`; `uri_overlaps.py`): they get the wider rule; `core/tests_identifiers.py`,
  `core/tests_platform_uris.py`, `core/tests_uri_overlaps.py`, `core/tests_ontology_export.py`.
- `KEPT_URI` (ORM filter for the same rule) must match `is_absolute_uri` exactly: one test runs both on the same cases.
- Notations (strict and legacy patterns) never contain `:`, so no notation turns into an address: a test states it.
- Browser readers of `isAbsoluteId` (`ref-input.tsx`, `reverse-name-input.tsx`, `entry-names.ts`, `use-reuse.ts`): unchanged rule
  there (it is already any scheme).

## Tasks
1. `is_absolute_uri`: `^[A-Za-z][A-Za-z0-9+.-]*:` (the browser's `ABSOLUTE`). `KEPT_URI` becomes the same pattern as a
   `local_id__regex` filter, defined next to `is_absolute_uri` (one place).
2. A shared case list in tests (`http`, `https`, `urn`, `tag`, `ftp`, a notation, a legacy notation, empty) checked against
   `is_absolute_uri`, `KEPT_URI` and (vitest) `isAbsoluteId`.
3. pytest: a `tag:` element through import (`continued`, namespace `tag:example.org,2026:`), release and OWL export keeps its
   address, is own inside that namespace and foreign outside it.
4. `docs/STATUS.md` (Platform URIs line), `CHANGELOG.md`; close Q180 (move to `docs/archive/decided-questions.md`).

## Acceptance criteria
- `UriBuilder.owns` and `isForeign` give the same answer for every case of the shared list.
- A `tag:` element in a release is written as it is (no namespace prefixed).

## Tests required
As in Tasks 2–3.

## Out of scope
Validating that a scheme is registered (IANA); moving to conserFAIRy addresses (WP-219).

## Review focus
That no caller relied on the narrow rule to reject odd input (e.g. `javascript:` in a `{uri}` value): such values must still be
refused where ADR-0018 asks for it (`safeHttpUrl`, `is_valid_iri` for exports).

## Decisions
None (Q180 recommendation; placed in this batch by the human 2026-11-26).

## Human steps
None.

## Result
- `identifiers.py`: `SCHEME`/`ABSOLUTE` (`^[A-Za-z][A-Za-z0-9+.-]*:`), `is_absolute_uri` uses it, `KEPT_URI` = `local_id__regex` of the
  same pattern (moved from `projects.py`), `ENTRY_ID_PATTERN` accepts any scheme (else a `tag:` entry had no RDF download).
- Task 3 deviates: a project namespace must be http(s) (`schemas.projects.Namespace`), so `tag:example.org,2026:` is refused at
  import. The test imports a `tag:` element into a `continued` project with namespace `https://example.org/t/` (foreign, kept
  through release and export, beside an own http element); "own inside a `tag:` namespace" is checked on `UriBuilder.is_own`.
  Whether namespaces should accept other schemes: Q182.
- Review focus: `{uri}` values stay `HttpUri` (http/https only), links in the browser `safeHttpUrl`; the wider rule reaches
  `is_valid_iri` (RDF output only, `javascript:` there is a valid IRI and never rendered) and the entry id (lookup only, 404).
  The test asserting 422 for `javascript:alert(1)` as entry id was rewritten to 404 (`tests_entry_rdf.py`).

## Review
2026-11-26, reviewer Claude (fresh session). Diff `reviewed..HEAD` (batches "Move to conserFAIRy addresses" and "Namespaces of any scheme"); `make tested` confirms the batch-end run covers HEAD.
- Seams looked at: `is_absolute_uri` callers via `identifiers.ABSOLUTE`; `KEPT_URI` moved next to it and used by `projects.py`
  (one pattern, checked against the same case list in `tests_absolute_ids.py`); `ENTRY_ID_PATTERN` (lookup only, a `javascript:` id
  answers 404, rewritten test named in Result).
- Review focus holds: `{uri}` values stay `HttpUri` (`schemas/refs.py`), browser links go through `safeHttpUrl` (`ExternalLink`,
  `import-report.tsx`, `property-value.tsx`); `is_valid_iri` only guards RDF output.
- Findings: none. Verdict: **pass**.
