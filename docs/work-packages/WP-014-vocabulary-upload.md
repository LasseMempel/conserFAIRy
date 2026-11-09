# WP-014: RDF vocabulary import (modes frozen and continued)

Status: done

Tier: strong+review (file parser)   ·   Depends on: WP-012, WP-013, WP-027   ·   Size: M

## Goal
A user uploads a SKOS file (Turtle, JSON-LD, RDF/XML) and chooses **frozen** (use as is, read-only) or **continued** (my own work, keep URIs and
notations, keep editing). The app creates the vocabulary project with its concept scheme, concepts, an import report and a base release.
The seed thesaurus is installed with one command. Mode `reused` is WP-039.

## Read first
`docs/adr/0020-*.md` (whole), `docs/adr/0002-*.md` § Decision, `docs/adr/0009-*.md` § Decision, `docs/adr/0018-*.md` § Uploads and parsers;
`docs/domain-model.md` § Import and export formats; `docs/import-formats.md` § SKOS vocabulary; `backend/core/services/resources.py`,
`core/schemas/registry.py`, `core/services/schemes.py`; the throwaway spike command from WP-011 (delete it in this package).

## Tasks
1. `core/services/importers/skos.py: SkosImporter` (rdflib, in-memory, no network, size limit): exactly one `skos:ConceptScheme` (0 or > 1 → 422 with a
   clear message), mapped through the `ConceptScheme` model onto the project; concepts → `skos:Concept` resources (`local_id` = full URI), properties
   mapped through `PropertyRegistry`; `narrower`-only hierarchy converted to `broader`; derived properties (`inScheme`, `topConceptOf`, `hasTopConcept`)
   dropped; `owl:deprecated true` → `status=deprecated`, `dcterms:isReplacedBy` → `replaced_by`; unknown predicates counted per IRI and dropped.
   **Strictness (decided 2026-11-09, Q27):** any invalid content rejects the whole file (422) with the complete error list (concept without
   `prefLabel`, invalid language tag, more than one `broader`, cycle, unresolvable `broader`, value failing the `Concept` model). One exception:
   a literal where a web-link property (registry kind `uri`, e.g. `rdfs:seeAlso`) expects an IRI is dropped and listed in the report.
2. Import report (JSON, returned and stored in `Project.import_report`): counts, unknown predicates, dropped literal links, deprecated concepts, license found (`dct:license`/`dct:rights`) or `unknown` with the rights warning (ADR-0020), and for
   `continued` the detected namespace (`vann:preferredNamespaceUri`, else longest common prefix of the concept URIs).
3. Project fields: `origin` = chosen mode, `uri` = scheme URI, `namespace` (`continued`: detected or user-confirmed), title/description/license from the
   scheme, one `provenance` entry; then `ReleaseService.create_base` (version from `owl:versionInfo`, else `"1"`).
4. API: `POST /api/projects/import/vocabulary` (multipart: file, `slug`, `mode` = `frozen`|`continued`, optional `namespace`; `dry_run=true` returns only
   the report, so the dialog can show the detected namespace and license before committing). Any logged-in user; creator becomes owner.
5. Management command `seed_vocabulary <file> --slug <slug> --mode frozen` (idempotent) and replace the WP-011 spike command.

## Acceptance criteria
- `seed_vocabulary fixtures/seeds/conservationthesaurus.ttl --slug conservationthesaurus --mode frozen` imports 1024 concepts with original URIs, creators/sources and the scheme data.
- A file with two concept schemes and a file with none are rejected with 422 and a readable message.
- A Turtle file with `owl:imports` of a remote URL, a JSON-LD file with a remote `@context`, and an RDF/XML file with an external entity
  import without any network request (tests run with network blocked) or fail with a clear report.
- Files above the size limit are rejected with 413; non-RDF files with 422 and a readable message.
- `frozen`: resource writes return 409. `continued`: a new concept gets a minted notation and the URI `namespace + notation`; deleting an imported
  concept returns 409 (published, deprecate instead); an imported `owl:deprecated` concept keeps its status and `replaced_by`.

## Tests required
Importer unit tests with small fixtures, the three security cases above, mode tests (frozen vs. continued), API permission test (anonymous denied, logged-in allowed).

## Out of scope
Mode `reused` with re-minting (WP-039), CSV (WP-030), import dialog UI (WP-020), license/provenance UI (WP-062), URI-pattern dialog (backlog).

## Review focus
Parser configuration (no network, entity resolution off), size limits, error messages do not echo raw file content unescaped.

## Human steps
None. The seed's 15 literal `rdfs:seeAlso` values are dropped on import (Q27); the owners may still apply the fix in
`docs/import-formats.md § Changes needed in the current seeds` in a later export. The seed project is public (Q18).

## Review
2026-11-09 · Claude Opus 5.5 (batch WP-004, WP-005, WP-014; `docs/review-checklist.md`) · `make test` green.

1. **Fixed** — `backend/core/services/resources.py` `bulk_create`: the `replaced_by` references from an import were stored without
   validation, so `dcterms:isReplacedBy <javascript:alert(1)>` was accepted as `{"uri": "javascript:…"}` (ADR-0018: URI check on input;
   it becomes an XSS risk once the UI renders it as a link). Each one now goes through the same `Ref` model as the deprecate endpoint. Test:
   `TestStrictness::test_replacement_must_be_an_http_uri`.
2. **Fixed** — `backend/core/services/importers/skos.py` `_deprecations`: `bool(value.toPython())` treated `owl:deprecated "false"`,
   `"0"` and IRIs as deprecated. Now only a literal `true`/`1` counts. Test: `TestStrictness::test_deprecated_needs_a_true_value`.
3. Note (no change) — parsers: Turtle never dereferences `owl:imports`; JSON-LD documents with remote/`@import` contexts (also nested ones)
   are rejected before parsing; RDF/XML gets a plain expat pass first (stops entity bombs), and external entities are not resolved.
   All of this is tested with sockets blocked. Size limit checked before reading (413); parser errors are one line capped at 300 chars,
   with no stack trace. Error values echo at most 60 chars of file content, as JSON strings (encoded on output).
4. Note (no change) — `dcterms:isReplacedBy` on a concept that is not deprecated is ignored silently (not in the report). Small report gap; backlog.

Verdict: **pass**.
