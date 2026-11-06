# WP-014: RDF vocabulary upload as uploaded project

Status: draft

Tier: strong+review (file parser)   ·   Depends on: WP-012, WP-013   ·   Size: M

## Goal
A user uploads a SKOS file (Turtle, JSON-LD, RDF/XML); the app creates a read-only `uploaded` vocabulary project with original URIs, an import report
and a base release. The seed thesaurus is installed with one command.

## Read first
`docs/adr/0002-*.md` § Decision (uploaded), `docs/adr/0009-*.md` § Decision, `docs/adr/0018-*.md` § Uploads and parsers;
`docs/domain-model.md` § Import and export formats; `docs/import-formats.md` § SKOS vocabulary; `backend/core/services/resources.py`, `core/schemas/registry.py`;
the throwaway spike command from WP-011 (delete it in this package).

## Tasks
1. `core/services/importers/skos.py: SkosImporter` (rdflib, in-memory, no network, size limit): one scheme per file (error if 0, choose by parameter if >1),
   concepts → `skos:Concept` resources (`local_id` = full URI), properties mapped through `PropertyRegistry`; `narrower`-only hierarchy converted to `broader`;
   unknown predicates counted per IRI and dropped.
2. Import report (JSON, returned and stored in `Project.import_report`): counts, unknown predicates,
   concepts without label, missing parents, cycles (via `GraphService`), license found (`dct:license`/`dct:rights`) or `unknown`.
3. Project fields: `origin=uploaded`, title/description from the scheme, `license`, one `provenance` entry; then `ReleaseService.create_base`.
4. API: `POST /api/projects/import/vocabulary` (multipart; any logged-in user; creator becomes owner) returning project + report.
5. Management command `seed_vocabulary <file> --slug <slug>` (idempotent) and replace the WP-011 spike command.

## Acceptance criteria
- `seed_vocabulary fixtures/seeds/conservationthesaurus.ttl --slug conservationthesaurus` imports 1024 concepts with original URIs and creators/sources.
- A Turtle file with `owl:imports` of a remote URL, a JSON-LD file with a remote `@context`, and an RDF/XML file with an external entity
  import without any network request (tests run with network blocked) or fail with a clear report.
- Files above the size limit are rejected with 413; non-RDF files with 422 and a readable message.
- Imported projects reject resource writes (409).

## Tests required
Importer unit tests with small fixtures, the three security cases above, API permission test (anonymous denied, logged-in allowed).

## Out of scope
Native import with re-minting (WP-039), CSV (WP-030), license dialog UI (WP-062), UI (WP-020).

## Review focus
Parser configuration (no network, entity resolution off), size limits, error messages do not echo raw file content unescaped.

## Human steps
Apply the seed fix in `docs/import-formats.md § Changes needed in the current seeds` (citations in `rdfs:seeAlso` → `dcterms:source`). The seed project is public (Q18).
