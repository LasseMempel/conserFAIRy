# WP-036: Vocabulary export (SKOS Turtle, JSON-LD, CSV)

Status: done   <!-- ready set by the human 2026-11-25 ("yes") -->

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
0. `core/services/exporters/output.py` (D1): formats, prefixes, serialisation, file names; `exporters/records.py` and
   `exporters/shacl.py` move onto it (their output unchanged: `tests_exports.py` byte-compares).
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
- D1 **Decided (human 2026-11-25): one writer for entries** (`ResourceRdfWriter`, vocabularies and ontologies; kind-specific parts are small
  additions) **on one output layer shared by every RDF writer**: prefixes, formats (`FORMATS` moves out of `exporters/records.py`),
  serialisation and file names in `exporters/output.py`; `RecordRdfWriter` and `ShaclProfileWriter` use it too (their content
  writing stays theirs: forms and records are a different input). Value helpers (literals) join this layer in WP-076.
- D2 **Decided (human 2026-11-25, Q151): one route per project and per release** (`/rdf`, `/releases/{v}/rdf`), the project kind chooses the
  writer; a project download is its current state, which every reader of the project already sees (public projects: everyone);
  a release download is the snapshot. WP-047 moves the record and SHACL downloads onto it.
- D3 **Decided (human 2026-11-25): cells starting with `=`, `+`, `-`, `@` get a leading `'`** in every CSV download (also WP-041).

## Human steps

## Result
- `exporters/output.py`: `FORMATS` (ttl, jsonld, csv), `RdfOutput` (graph with shared/own prefixes, `serialize`, `file_name`),
  `ExportCache`; `RecordRdfWriter`, `ShaclProfileWriter` and `RecordExportService` use it (output compared before/after:
  isomorphic graphs, same prefixes; blank node order is not byte-stable in rdflib anyway).
- `exporters/resources.py`: `ProjectContent` (live rows or a release snapshot, namespace, scheme URI, version, version IRI) and
  `ResourceRdfWriter` (registry fields by kind; `und` untagged; agents as ORCID URI or name; deprecation; kind additions as a
  callback). `exporters/vocabulary.py`: `VocabularyExport` (scheme header via `ProjectHeaderService.data_of`, new, and
  `vann:preferredNamespaceUri`; derived inScheme/topConceptOf/hasTopConcept/narrower; `notation` = local id of minted concepts;
  CSV). `services/project_rdf.py`: `ProjectRdfService` (kind → writer, cache key, live/release). `api/rdf.py`: the two routes.
  `UriBuilder.namespace_uri` split out of `project_uri`.
- CSV: languages = project languages, then other languages in the data, untagged (`und`) last without `@`; references as the
  target's notation (a kept URI where a concept has no notation); added `deprecated` and `isReplacedBy` columns; `|` and `\`
  inside a value are escaped (`csv_value`). Both decided by the human 2026-11-25 (Q164), ADR-0007 revised.
- Frontend: "Download all" on the terms page, vocabulary formats in each version's menu (`projectRdfUrl`, `vocabularyDownloads`);
  `errors.export.wrong_kind` in de + en; `export` added to the error-code areas in `tests_error_codes.py`.
- Tests: `core/tests_vocabulary_export.py` (writer, deprecation, own namespace, round trip through `SkosMapper`, seeded
  thesaurus re-imported as a frozen vocabulary equals the original, CSV header and values, formula cells, release equals
  snapshot, permissions, wrong kind, anonymous cached and throttled); `concepts-view.test.tsx` (download links per format).

## Review
2026-11-26, reviewer Claude Opus 5.5 (batch review of queue lines 1–3, diff `reviewed..ae3220f`).
- Permission before cache: `core/api/rdf.py::_service` builds `ProjectRdfService` from `ProjectService.get`; `EntriesDownload.live`
  caches only after it, key = pk, slug, revision, `updated_at`, project URI, cited imports, format (`project_rdf.py:31`). OK.
- CSV injection (D3): `csv_cell` on every cell incl. `notation` (`exporters/vocabulary.py:100`); headers come from the registry
  and stored language keys. `|`/`\` escaping per Q164. File names from validated slugs/versions only (`RdfOutput.file_name`). No
  network access while writing (rdflib serialise only).
- Seams looked at: `ProjectHeaderService.data`/`data_of` (callers `headers.py`, `vocabulary.py`, `ontology.py`),
  `UriBuilder.namespace_uri`/`project_uri` (`identifiers.py`, `resources.py`), `RecordExportService.cached` → `ExportCache`
  (`record_export.py`, `project_rdf.py`), `ReleaseService.snapshot` rows = live rows (same `ROW_FIELDS`). No write path added.
- Note (open, row Q176 item 5): cells starting with a tab or carriage return are not prefixed; D3 names four characters, OWASP
  also lists these two.
- Verdict: **pass**.
