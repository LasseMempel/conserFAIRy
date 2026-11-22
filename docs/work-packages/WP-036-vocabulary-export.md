# WP-036: Vocabulary export (SKOS Turtle, JSON-LD, CSV)

Status: draft

Tier: strong+review   ·   Depends on: WP-011   ·   Size: M (one commit series)
<!-- Roadmap row says cheap; it adds endpoints (AGENTS.md § Security-sensitive areas → +review) and the shared registry-driven RDF
     writer that WP-179, WP-047 and WP-038 build on (design across files → strong). -->

## Goal
A vocabulary project, as it is now and as each of its releases, downloads as SKOS (Turtle, JSON-LD) and as CSV in the format of
ADR-0007: scheme header, concepts with every registry property, derived `narrower`, `inScheme`, `topConceptOf` and `notation`
written (ADR-0011), deprecation and replacements (ADR-0004). The RDF writer is driven by the property registry (ADR-0012, ADR-0016),
so the OWL export (WP-179) reuses it.

## Read first
`docs/adr/0011-project-metadata-and-derived-properties.md` § Decision; `docs/adr/0007-vocabulary-csv-format.md` § Decision;
`docs/adr/0016-pydantic-models-as-property-registry.md` § Decision; `backend/core/schemas/registry.py` (`rdf_field`, `PropertyInfo`,
`csv_header`); `backend/core/schemas/skos.py`; `backend/core/api/exports.py` (`_download`, throttle, caching);
`backend/core/services/releases.py` (`snapshot`); `frontend/src/components/project/release-list.tsx` (download menu).

## Seams
- Live state vs release: the writer takes resource rows (live `Resource` rows or a snapshot's `resources`) and the header, so both
  paths share it; a release export equals the snapshot exactly (test).
- Read permission and caching as the record export: `ProjectService.get` first, `cached(...)` only after it (STATUS rule); private
  projects 404 for strangers; anonymous throttled (`ANONYMOUS_EXPORTS`).
- `make api-check`: new operations in the generated client; download links are plain `<a download>` (`lib/export-urls.ts`), no fetch.
- Import round trip: the SKOS importer (`importers/skos.py`) reads the Turtle back to the same concepts (test), so export and
  import cannot drift. CSV has no importer yet (WP-030): a header test pins ADR-0007.
- Platform vs own namespace (ADR-0020): concept URIs come from `UriBuilder`/`Resource.uri`, never rebuilt in the writer.

## Tasks
1. `core/services/exporters/resources.py`: `ResourceRdfWriter` (registry-driven: each `rdf_field` → predicate, lang maps →
   language-tagged literals, refs → URIs via `UriBuilder`; derived properties added by kind; deprecation `owl:deprecated` +
   `dct:isReplacedBy`). One class, kind-specific additions passed in (D1).
2. `core/services/exporters/vocabulary.py`: scheme header (ConceptScheme from `Project`), concepts, `narrower`/`topConceptOf`/
   `inScheme`/`notation`; CSV writer per ADR-0007 (`notation`, `prefLabel@<lang>` per project language, `|` for several values,
   `broader` = parent notation), columns from `PropertyInfo.csv_header`.
3. API under the scheme of Q151 (D2): `GET /api/projects/{slug}/rdf?format=ttl|jsonld` and
   `GET /api/projects/{slug}/releases/{version}/rdf?format=…` for vocabularies, plus `format=csv`; other kinds answer 422
   `export.wrong_kind` (ADR-0027) until WP-179/WP-047 add theirs. New router module `core/api/rdf.py` if `exports.py` would pass the limit.
4. Frontend: download menu on the vocabulary's terms page and on each release (`release-list.tsx`), `lib/export-urls.ts` helpers.
5. i18n de + en; `docs/STATUS.md` (new line: exports), `CHANGELOG.md`.

## Acceptance criteria
- The seeded thesaurus downloads as Turtle; re-importing it as a new frozen vocabulary yields the same concepts, labels and hierarchy.
- The CSV header of the thesaurus is `notation,prefLabel@de,prefLabel@en,…,broader,…` (ADR-0007).
- A private vocabulary's export answers 404 to a stranger and 200 to a viewer.

## Tests required
Writer: registry fields, derived properties, deprecated + replaced, own namespace kept; round trip through `SkosMapper`; CSV header and
`|` values; endpoints: permission tests (viewer allowed, stranger 404, anonymous on public allowed and throttled), wrong kind 422,
release equals snapshot; frontend: download links per format.

## Out of scope
OWL export (WP-179). One naming scheme for all downloads and RDF view per resource (WP-047). Resolver (WP-038). CSV import (WP-030).

## Review focus
Permission before cache; CSV injection (cells starting with `=`, `+`, `-`, `@` are prefixed with `'`, D3); file names from validated
slugs/versions only; no network access while writing.

## Decisions
- D1 **One registry-driven writer for vocabularies and ontologies.** **Recommendation: yes** (`ResourceRdfWriter`; ADR-0016 says the
  registry drives RDF); kind-specific parts (scheme header here, union lists in 179) are small additions, not copies.
- D2 **URL scheme (Q151, decided at approval so 036 and 179 do not move later).** **Recommendation:** one route per project and
  per release (`/rdf`, `/releases/{v}/rdf`), the project kind chooses the writer; WP-047 moves the existing record and SHACL
  downloads onto it.
- D3 **CSV injection guard** (spreadsheets run formulas). **Recommendation: prefix risky cells with `'`** in CSV downloads, as the
  record CSV export (WP-041) will; noted for both in Q151.
- D4 **Tier**: the row says cheap; **recommendation: strong+review** (endpoints + shared writer). Roadmap tier cell updated.

## Human steps

## Result

## Review
