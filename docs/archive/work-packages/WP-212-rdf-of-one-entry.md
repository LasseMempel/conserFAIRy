# WP-212: The RDF of one entry (term, class, property, record), shown in technical details

Status: done   <!-- ready set by the human 2026-11-25 ("yes") -->

Tier: strong+review   ·   Depends on: WP-036, WP-179, WP-047   ·   Size: S–M (one commit series; split from WP-047, 2026-11-25)
<!-- +review: new endpoints (AGENTS.md § Security-sensitive areas); rendering of user-supplied text (the Turtle view). -->

## Goal
Every single entry (term, class, property, record) has its own RDF: its statements in Turtle or JSON-LD, live and in each release,
shown read-only under technical details of its detail panel or record page and downloadable. This is the RDF the resolver (WP-038)
redirects to.

## Read first
`docs/work-packages/WP-036-vocabulary-export.md` § Tasks 1, 3; `docs/work-packages/WP-047-rdf-downloads-for-every-kind.md` § Tasks 1, 2;
`backend/core/api/exports.py` (`export_record`); `backend/core/services/record_export.py` (`record`);
`frontend/src/lib/export-urls.ts`; `frontend/src/components/technical-details.tsx`; `docs/open-questions.md` § Q153.

## Seams
- No new writer: one `ResourceRdfWriter` call for one row (terms, classes, properties; 036/179) or `RecordExportService.record`
  (records, unchanged output).
- Routes follow Q151 (047): `…/resources/item/rdf?id=` and `…/releases/{v}/resources/item/rdf?id=`; records `…/records/{id}/rdf`
  (and per release); the old `…/records/{id}/export` goes, the frontend follows (`lib/export-urls.ts`); `make api-check`.
- Permission: `ProjectService.get` first, as every export; one row, not cached.
- Tier-1 screens: the view sits only inside `TechnicalDetails` (ADR-0023); the tier-1 no-technical-text tests stay green.

## Tasks
1. API: the per-entry routes above, live and per release (Q153: a release answers its snapshot row; unknown id → 404 like an
   unknown project).
2. Frontend: `EntryRdf` (Turtle in a read-only `<pre>`, encoded text, a download link per format) inside `TechnicalDetails` of the
   resource detail panel and the record page.
3. i18n de + en; `docs/STATUS.md` (exports line), `CHANGELOG.md`.

## Acceptance criteria
- A class's technical details show its own OWL statements; a term's its SKOS statements; a record's its record RDF.
- A released term's RDF from `…/releases/{v}/…` equals its snapshot row; a private project's entry is 404 for strangers.

## Tests required
Endpoint per kind × live/release × format; permission tests (viewer allowed, stranger 404, anonymous public allowed); vitest:
`EntryRdf` renders text, not HTML, and appears only in technical details.

## Out of scope
Content negotiation (WP-038). Inferred statements (WP-143).

## Review focus
The view renders text, never HTML; `id` validated as a notation or kept URI before lookup; one permission path for every kind.

## Decisions
None of its own (URL scheme: 036 D2 / Q151; live or release: Q153 via WP-038 D2).

## Human steps
None.

## Result
- Backend: `core/services/entry_rdf.py` (`EntryRdfService`) writes one term, class or property with the kind's own writer
  (`VocabularyExport`/`OntologyExport` `body(fmt, header=False)`: the entry's statements, without the scheme/`owl:Ontology` node;
  derived `inScheme`, `topConceptOf`, the parent's `narrower`, OWL unions as in the project download), from the live row
  (`ProjectContent.live(only=)`) or the release snapshot row. Routes in `core/api/rdf.py`: `GET …/resources/item/rdf?id=` and
  `…/releases/{v}/resources/item/rdf?id=` (`id` must match `ENTRY_ID_PATTERN`: a notation or a kept URI without IRI-excluded
  characters, else 422; unknown → 404; documentation and form projects → 422 `export.wrong_kind`). Records in `core/api/exports.py`:
  `…/records/{id}/rdf` (was `…/export`, removed) and `…/releases/{v}/records/{id}/rdf` (`RecordExportService.release(v, only=)`:
  the snapshot row, 404 if the release does not hold it). Not cached; `ProjectService.get` first in every route. File names
  `<slug>[-<version>]-<entry>.<kind>.<ext>`; a kept URI is named by its last segment (`EntryRdfService.file_part`).
- Frontend: `EntryRdf` (`components/entry-rdf.tsx`, hook `use-entry-rdf.ts`, `parseAs: "text"`, refetched on every open) shows
  the Turtle in a `<pre>` and the downloads; it sits in the `TechnicalDetails` of the resource detail panel (`ResourceFields`
  `technicalExtra`) and of an existing record's page (own panel below the completeness check). `lib/export-urls.ts`:
  `entryRdfUrl(slug, {record}|{resource}, format, version?)` replaces `recordExportUrl`; `ConnectionsTarget` is now `EntryTarget`.
- Tests: new `core/tests_entry_rdf.py`, `entry-rdf.test.tsx`, a case in `resource-detail.test.tsx` and `export-urls.test.ts`.
  Rewritten for the renamed record route only (URL `…/export` → `…/rdf`): `tests_exports.py` (permissions, downloads),
  `tests_record_classes.py` (reads), `records.test.tsx` (menu hrefs), `export-urls.test.ts` (record URL).
- Not done: a released record is its snapshot row only, without the back references of its linked lists that the live record
  adds (`RecordExportService._linked` reads live links); the frontend shows the live RDF only (no release view of single entries
  exists yet). A term's RDF names its parent (`broader`) but not its children (`narrower` is written on the parent side).

## Review
2026-11-26, reviewer Claude Opus 5.5 (batch review of queue lines 1–3, diff `reviewed..ae3220f`).
- `id` validated by `ENTRY_ID_PATTERN` before lookup; `EntryRdfService.file_part` reduces a kept URI to `[A-Za-z0-9._~-]`, so the
  `Content-Disposition` header needs no encoding. One permission path (`ProjectService.get`) for terms, classes, properties
  and records; not cached.
- Frontend: Turtle as a React text child in `<pre>` (no HTML); `EntryRdf` sits only in `TechnicalDetails`, whose Radix
  content mounts on open, so the request runs only then. No ad-hoc fetch (generated `entryRdfOptions`/`recordRdfOptions`).
- The Result's "Not done" points lived only here: now row Q176 items 1–3.
- Verdict: **pass**.
