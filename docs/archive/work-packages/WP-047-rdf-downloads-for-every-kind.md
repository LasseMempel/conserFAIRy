# WP-047: RDF view and download for every kind and release, one naming scheme

Status: done   <!-- ready set by the human 2026-11-25 ("yes") -->

Tier: strong+review   ·   Depends on: WP-036, WP-179, WP-025   ·   Size: M (one commit series)
<!-- +review: endpoints change (one naming scheme, per-resource RDF). -->

**Split (Prepare 2026-11-22, 2026-11-25):** the backlog row 047 holds three packages: **047** = one naming scheme for every RDF
download (SKOS, OWL, SHACL, records; live and release); **WP-212** = the RDF of a single entry (view in technical details, the target of
the resolver); **WP-194** = the package export (Q42). 047 alone was over size M.

## Goal
Every kind of project downloads its RDF under one URL and file-name scheme, live and per release: vocabulary (SKOS, 036), ontology
(OWL, 179), form (SHACL), records (025). The RDF of a single entry is WP-212.

## Read first
`backend/core/api/exports.py`; `backend/core/api/profiles.py` (`shapes.ttl`); `docs/work-packages/WP-036-vocabulary-export.md`
§ Tasks 3; `docs/work-packages/WP-179-owl-export.md` § Tasks 2; `frontend/src/lib/export-urls.ts`; `frontend/src/components/download-menu.tsx`;
`frontend/src/components/technical-details.tsx`; `docs/open-questions.md` § Q151.

## Seams
- Existing download URLs (records `…/export`, `…/releases/{v}/export`, `profile/shapes.ttl`) move to the scheme of 036/179 (D1);
  the frontend builds every URL in `lib/export-urls.ts`, so it changes in one place; `make api-check`.
- Caching after the permission check (STATUS rule).
- Profile SHACL release download: `ShaclProfileWriter` from the release (`ProfileSource.of_release`), so a released form's shapes
  are downloadable (today only the live ones).
- The single-record download (`…/records/{id}/export`) is not touched here; WP-212 moves it onto the per-entry route.

## Tasks
1. URL scheme (D1, routes from WP-036): `/rdf` and `/releases/{version}/rdf` also answer forms (SHACL, live and released) and
   documentation projects (records); the old routes `…/export`, `…/releases/{v}/export` and `profile/shapes.ttl` go (no backward
   compatibility in dev; `shapes.ttl` keeps its ETag on the new route), the frontend follows.
2. File names (D2): `<slug>[-<version>].<kind>.<ext>` (`kur-form-0.4.shacl.ttl`, `thesaurus.skos.jsonld`).
3. Download menus everywhere from one helper (`linkedDataDownloads` generalised): terms page, classes page, form page, records page,
   each release.
4. `docs/STATUS.md` (exports line), `CHANGELOG.md`; Q151 to `docs/archive/decided-questions.md`.

## Acceptance criteria
- Each project kind and each release offers Turtle and JSON-LD (ontologies also RDF/XML) under `/rdf`; file names follow D2.
- Old export routes return 404; no frontend link points to them.

## Tests required
Endpoint per kind × live/release × format (status, content type, file name); permission tests for every new operation (viewer
allowed, stranger 404, anonymous public allowed); frontend: URL helpers and download menus.

## Out of scope
RDF of a single entry (WP-212). Package export and the LOD model (WP-194, Q42). Content negotiation (WP-038). Inferred statements (WP-143).

## Review focus
One permission path for every kind (no kind skips `ProjectService.get`); the RDF view renders text, never HTML; file names only from
validated slugs and versions.

## Decisions
- D1 **Decided (human 2026-11-25, Q151): one URL scheme**: records and SHACL move onto `/rdf`; old routes go without aliases (no backward
  compatibility in dev).
- D2 **Decided (human 2026-11-25): file names `<slug>[-<version>].<kind>.<ext>`**, kind ∈ `skos`, `owl`, `shacl`, `records`.
- D3 **Decided (human 2026-11-25): split 047 / 212 / 194.**

## Human steps

## Result
- Backend: `core/services/project_rdf.py` holds one download per kind (`DOWNLOADS`: `VocabularyDownload`, `OntologyDownload`,
  `FormDownload`, `RecordsDownload`), each with `NAME` (file-name kind) and `FORMATS`; `core/api/rdf.py` serves all of them and
  answers 304 for a form's live shapes on a matching `If-None-Match` (ETag via `ProfileService.etag`, unchanged formula). The
  format is checked before anything else (422 before 404 for an unstarted form). `ShaclProfileWriter.write(fmt)` also writes
  JSON-LD; `RdfOutput.file_name(..., kind=)`. Removed: `export_records`, `export_release`, `profile_shapes`.
- Frontend: `projectDownloads(kind, slug, t, version?)` builds every project menu (terms, classes, records, form, each release);
  `linkedDataDownloads` takes a format list (CSV labelled as table); `projectExportUrl`, `releaseExportUrl`,
  `vocabularyDownloads`, `ontologyDownloads`, `entriesDownloads` deleted. The form page shows a "Download" menu beside the class
  form tabs.
- Tests rewritten for the new routes and names: `tests_exports` (records live/release, old routes 404), `tests_profile_schema`
  (form permissions incl. JSON-LD, ETag 304, release download, `shapes.ttl` 404), `tests_vocabulary_export` (wrong-kind test now
  asks a form for CSV, since forms have a download), `tests_ontology_export`, `tests_limits`, `tests_audit` (AUDIT-14 on the new
  route, still xfail); frontend `export-urls.test.ts` (new), form page and form release menus, `records.test.tsx` URLs.
- Not changed: `docs/domain-model.md` § Exports still says "generated `profile.shapes.ttl`" (wording only).

## Review
2026-11-26, reviewer Claude Opus 5.5 (batch review of queue lines 1–3, diff `reviewed..ae3220f`).
- Old routes (`/export`, `/releases/{v}/export`, `/profile/shapes.ttl`) removed without aliases (D1); `rg` finds no other
  readers (the e2e setup only names the seed file). `ProfileService.etag` keeps the old formula; 304 tested.
- Format checked before lookup (422 before 404) is deliberate and leaks nothing (the kind of a readable project only).
- Fixed in the review: `docs/domain-model.md` § Exports still named "generated `profile.shapes.ttl`" (the Result's open note);
  now the form's SHACL download.
- Verdict: **pass**.
