# WP-047: RDF view and download for every kind and release, one naming scheme

Status: draft

Tier: strong+review   ·   Depends on: WP-036, WP-179, WP-025   ·   Size: M (one commit series)
<!-- +review: endpoints change (one naming scheme, per-resource RDF). -->

**Split (Prepare 2026-11-22):** the backlog row 047 holds two packages: **047** = one naming scheme for every RDF download (SKOS,
OWL, SHACL, records; live and release) and an RDF view of single resources; **WP-194** = the package export (vocabularies +
ontology + profile + records in one download, LOD export model, Q42).

## Goal
Every kind of project downloads its RDF under one URL and file-name scheme, live and per release: vocabulary (SKOS, 036), ontology
(OWL, 179), form (SHACL), records (025). Every single resource (term, class, property, record) has an RDF view: its own statements
in Turtle, shown under technical details and downloadable. The per-resource RDF is the one the resolver (WP-038) serves.

## Read first
`backend/core/api/exports.py`; `backend/core/api/profiles.py` (`shapes.ttl`); `docs/work-packages/WP-036-vocabulary-export.md`
§ Tasks 3; `docs/work-packages/WP-179-owl-export.md` § Tasks 2; `frontend/src/lib/export-urls.ts`; `frontend/src/components/download-menu.tsx`;
`frontend/src/components/technical-details.tsx`; `docs/open-questions.md` § Q151.

## Seams
- Existing download URLs (records `…/export`, `…/releases/{v}/export`, `profile/shapes.ttl`) move to the scheme of 036/179 (D1);
  the frontend builds every URL in `lib/export-urls.ts`, so it changes in one place; `make api-check`.
- Per-resource RDF: one `ResourceRdfWriter` call for one row (terms, classes, properties) or `RecordExportService.record`
  (records): no new writer.
- Caching after the permission check (STATUS rule); per-resource views are not cached (one row).
- Profile SHACL release download: `ShaclProfileWriter` from the release (`ProfileSource.of_release`), so a released form's shapes
  are downloadable (today only the live ones).
- Tier-1 screens: the RDF view sits only inside `TechnicalDetails` (ADR-0023).

## Tasks
1. URL scheme (D1, routes from WP-036): `/rdf` and `/releases/{version}/rdf` also answer forms (SHACL, live and released) and
   documentation projects (records); the old routes `…/export`, `…/releases/{v}/export` and `profile/shapes.ttl` go (no backward
   compatibility in dev; `shapes.ttl` keeps its ETag on the new route), the frontend follows.
2. File names (D2): `<slug>[-<version>].<kind>.<ext>` (`kur-form-0.4.shacl.ttl`, `thesaurus.skos.jsonld`).
3. `GET /api/projects/{slug}/resources/item/rdf?id=…&format=` (terms, classes, properties) and records' `…/records/{id}/rdf`;
   view in `TechnicalDetails` of the detail panel and the record page (Turtle, read-only `<pre>`, encoded text), with download.
4. Download menus everywhere from one helper (`linkedDataDownloads` generalised): terms page, classes page, form page, records page,
   each release.
5. `docs/STATUS.md` (exports line), `CHANGELOG.md`; Q151 to `docs/archive/decided-questions.md`.

## Acceptance criteria
- Each project kind and each release offers Turtle and JSON-LD (ontologies also RDF/XML) under `/rdf`; file names follow D2.
- A class's technical details show its own OWL statements; a term's its SKOS statements; a record's its record RDF.
- Old export routes return 404; no frontend link points to them.

## Tests required
Endpoint per kind × live/release × format (status, content type, file name); permission tests for every new operation (viewer
allowed, stranger 404, anonymous public allowed); per-resource RDF for each kind; frontend: URL helpers, RDF view only in technical
details (tier-1 no-technical-text test still passes).

## Out of scope
Package export and the LOD model (WP-194, Q42). Content negotiation (WP-038). Inferred statements (WP-143).

## Review focus
One permission path for every kind (no kind skips `ProjectService.get`); the RDF view renders text, never HTML; file names only from
validated slugs and versions.

## Decisions
- D1 **One URL scheme** (Q151, decided with WP-036 D2). **Recommendation:** records and SHACL move onto `/rdf`; old routes go;
  does anything outside the app link `profile/shapes.ttl`? (Not known; if so, keep it as an alias.)
- D2 **File names.** **Recommendation:** `<slug>[-<version>].<kind>.<ext>`, kind ∈ `skos`, `owl`, `shacl`, `records`.
- D3 **Split 047 / 194** as above. **Recommendation: yes**; 194 stays in line 4 (RDF everywhere) only if Q42 is decided at approval, else after the
  meeting.

## Human steps

## Result

## Review
