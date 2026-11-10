# WP-029: Documentation package (one upload, one transaction)

Status: draft

Tier: strong+review   ·   Depends on: WP-016, WP-071   ·   Size: M (one commit series)

## Goal
One upload brings vocabularies, an ontology and a profile into the app in one transaction and in the right order; `manage.py seed_package`
imports the three seeds the same way. The setup wizard offers the package as its first option.

## Read first
`docs/open-questions.md` Q35; `docs/adr/0018-user-input-and-output-encoding.md` § Decision; `docs/adr/0020-import-modes-and-namespaces.md`
§ Decision; `backend/core/services/importers/base.py` (`ProjectImportService.run`), `profile.py`, `rdf.py` (`RdfReader`, size limit);
`backend/core/management/seed.py`; `backend/core/api/imports.py`; `frontend/src/components/imports/setup-wizard.tsx`, `setup-flow.ts`.

## Tasks
1. `services/importers/package.py` — `PackageReader`: zip from bytes in memory (never extracted to disk); limits per D4; entries classified
   by content (`skos:ConceptScheme` → vocabulary, `owl:Ontology` → ontology, `cfy:Profile` → profile) or by the optional manifest (D2).
2. `PackageImportService`: opens one `transaction.atomic()`, runs the existing import services in order vocabularies → ontology → profile
   (their own atomic blocks become savepoints), applies D3 to entries already present, rolls back everything on the first error and reports
   it with the entry name; `dry_run` as in the single imports. Combined report = one section per entry + a summary line.
3. API `POST /api/projects/import/package` (multipart: file, slug prefix or per-entry slugs, visibility, dry_run); logged-in users only.
4. `manage.py seed_package` (reads the three files from `fixtures/seeds/` as one package, public, no owner; idempotent like the seed commands).
5. Setup wizard: first step "Upload a documentation package (zip)" or "three files one by one" (current flow); one combined report;
   wording and defaults per WP-071 (ADR-0023 A4).
6. Docs: `docs/import-formats.md` § Package; `docs/STATUS.md`.

## Acceptance criteria
- The seed zip imports into 3 projects in one request; the profile's bindings resolve to the imported thesaurus.
- Any failing entry (bad RDF, taken slug, profile without its ontology) leaves no project behind.
- Limits per D4 → 413/422 with a clear message; path traversal names, nested zips and unknown file types are rejected.

## Tests required
Service: happy path, rollback on each kind of failure, D3 skip, limits (zip bomb ratio, entry count, entry name), manifest vs. detection.
API: permission test (logged-in allowed, anonymous denied), dry run creates nothing. Command: idempotent. Frontend: wizard package path.

## Out of scope
TriG input, export of a package (WP-047), records in a package, remote fetching.

## Review focus
Zip parsing (bomb, traversal, symlinks, encrypted entries), atomicity across the three importers, visibility of reused existing projects.

## Decisions needed (recommendations first)
- **D1 Format (Q35):** zip of the existing files (Turtle/JSON-LD/RDF-XML). *Recommended* — reuses the readers, the seed files go in unchanged.
  Alternative: TriG with one named graph per artifact (one file, but a new mapping convention).
- **D2 Manifest:** optional `manifest.json` (`[{file, kind, slug, mode}]`); without it, kinds are detected by content and slugs are derived
  from the titles. *Recommended.*
- **D3 Already present:** an entry whose scheme/ontology/profile URI already exists in a project visible to the user is not imported again;
  the existing project is used (report line "already present, used as is"). *Recommended* — lets the seeds and a package coexist.
  Alternative: reject the package.
- **D4 Limits:** zip ≤ `UPLOAD_MAX_BYTES`, uncompressed total ≤ `UPLOAD_MAX_BYTES`, ≤ 20 entries, compression ratio ≤ 100, flat names only.
  *Recommended.*
- **D5 Content:** 0..n vocabularies, at most one ontology and one profile per package. *Recommended.*
- **D6 Wizard in this package** (so it depends on WP-071 for the wording). *Recommended.* Alternative: backend + command only, drop the
  dependency on WP-071.

## Human steps
Decide D1–D6.
