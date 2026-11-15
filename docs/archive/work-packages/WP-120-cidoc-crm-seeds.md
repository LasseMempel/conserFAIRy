# WP-120: CIDOC CRM and its extensions as shipped ontologies

Status: done

Tier: strong+review   ·   Depends on: WP-015, WP-133 (D1)   ·   Size: M (one commit series)

## Goal
`manage.py seed_cidoc` installs CIDOC CRM 7.1.3, CRMsci, CRMinf, CRMdig, CRMarchaeo, CRMtex and CPM from `fixtures/seeds/cidoc/` as
public frozen ontology projects that import each other, and `seed_demo` runs it before KuR, so the KuR data model builds on CRM. The
importer gains the fallbacks of ADR-0029 § 1, which help every upload, not only these files.

## Read first
`docs/adr/0029-cidoc-crm-reference-model.md` § Decision 1–2; `docs/open-questions.md` Q93;
`backend/core/services/importers/owl.py` (`OwlMapper.map`, `_header`); `backend/core/services/importers/mapping.py`
(`RdfMapper.version`, `version_iri`, `values`); `backend/core/services/importers/ontology.py` (`OntologyImportService.prepare`, `_latest`);
`backend/core/management/seed.py` (`SeedCommand`); `backend/core/management/commands/seed_demo.py`; `docs/install.md § 4. Seeds and the example`.

## Seams
- Every OWL upload (`POST /api/projects/import/ontology`, dry run and import) runs the same fallbacks: a file with `dcterms:title` and a
  valid `owl:versionInfo` keeps both (existing `tests_ontology_import.py` cases pass unchanged); new cases per fallback.
- Edition import (`EditionImportService`, WP-098) maps through `OwlMapper` too: a newer CRM edition gets the same title/version fallback
  (test: CRM 7.1.3 as an edition of a project seeded from a trimmed 7.1.2-style file is not needed; one test that the edition dry run of
  the CRM file over itself reports no changes).
- `Project.imports` gets a cycle (CRMsci ↔ CRMinf). Today's readers (`ProjectConnections`, `ReleaseService` imports listing,
  `OntologyReuseService`) read one level only; test that both list each other and that `ProjectConnections` terminates. WP-137 must
  traverse with a visited set (written into its row).
- `LinkBuilder` resolves `{uri}` superclasses of KuR (`crm:E…`) to the CRM project (connected via `Project.imports`); test that a KuR
  class's `subClassOf crm:E7_Activity` gets a `ResourceLink.target` after `seed_demo`.
- Search and lists: CRM brings about 100 classes and 300 properties per edition; `tests_*` speed tests are not affected (no new
  table statistics problem, Q101: imports of this size took < 1 s for the KuR seed); the seed test asserts counts only.

## Tasks
1. `OwlMapper._header`: title fallback order `dcterms:title` → `dc:title` → `rdfs:label` → the ontology's short name (last path segment
   of the ontology IRI, e.g. `crmsci`, upper-cased only if the file gives nothing else: keep it as is).
2. `RdfMapper.version`: when `owl:versionInfo` is not a valid release version (prose), use the last non-empty path segment of
   `owl:versionIRI` if that is valid (`7.1.3`); else reject as today. Report `version_source: "versionInfo" | "versionIRI" | "default"`
   and keep the prose in the header as `versionInfo` text (it is shown as the description of the edition, D3).
3. Overlong texts: a literal over the `SafeText` limit (10 000) in `rdfs:comment`/`skos:definition` is cut at the last paragraph end
   (blank line, else sentence end) before about 2 000 characters and ends with " …"; the report lists `shortened_texts` (count and
   the first `MAX_LISTED` element addresses). Other fields over the limit are still refused.
4. `OntologyImportService.prepare`: a version IRI that names no visible release resolves to the latest release of the project whose
   URI is that IRI without its last segment (`…/cidoc-crm/7.1.2/` → CRM), status `"other_version"` with the version used; the import
   report and `ImportFlow` show it as a note (existing i18n key pattern of `imports`, de + en).
5. `seed_cidoc` command (new, `core/management/commands/seed_cidoc.py`, uses `seed_ontology` per file): fixed order CRM → CRMinf →
   CRMsci → CRMdig → CRMarchaeo → CRMtex → CPM, fixed slugs (D2), licence CC BY 4.0 for the six FORTH files, none for CPM (Q93 b).
   Afterwards a second pass links imports that were unresolved because their target came later (CRMinf → CRMsci) through one service
   method `OntologyImportService.link_imports(project, iris)` (same resolution as `prepare`, adds missing releases only). Idempotent.
6. `seed_demo`: `seed_cidoc` first, then the three seeds as today. `docs/install.md § 4. Seeds and the example` table: the seven rows.
7. `docs/import-formats.md § OWL ontology`: the fallbacks (title, version, shortened texts, other version of an import); `docs/STATUS.md`;
   `CHANGELOG.md`; close Q93 (move to `docs/archive/decided-questions.md`).

## Acceptance criteria
- `manage.py seed_cidoc` on an empty database creates seven public frozen ontology projects; run twice, it changes nothing (test).
- CRM: title "CIDOC CRM" from `rdfs:label` or short name (whatever the file gives), version `7.1.3`, version IRI kept, licence CC BY 4.0
  (test on the real file).
- CRMsci imports CRMinf and CRMinf imports CRMsci; CRMarchaeo imports CRM 7.1.3 marked "other version" of 7.1.2 (test).
- The longest CRM comment is stored shortened at a paragraph end, ≤ 2 000 characters plus " …"; the report lists it (test).
- An upload with prose `owl:versionInfo` and no `owl:versionIRI` is refused as today (test).
- After `seed_demo`, KuR's `Project.imports` contains the CRM release (test).

## Tests required
pytest: `tests_ontology_import.py` (each fallback with small inline Turtle: title, version from IRI, shortened text, other-version
import, unchanged strict refusals); `tests_seed_cidoc.py` (new: real files, counts per project, imports incl. the cycle, idempotence,
KuR link after `seed_demo`); upload API test that the fallbacks also apply there (allowed/denied already covered: no new endpoint).

## Out of scope
Inverse and equivalent properties (WP-133, already in place when this runs, D1); unions in domain/range (WP-132); CRM-aware designer
(WP-137); CRM checks (WP-144); a harvester or newer editions (ADR-0029 § 1: edition import).

## Review focus
Importer path (`backend/core/services/importers/`): the fallbacks must not loosen anything else (Q27 strictness), the shortened text
goes through `clean_text` like any literal, `other_version` resolution only among projects the user may see (no existence leak).

## Decisions
- D1: order in the batch. Decided (human, 2026-11-15, as recommended): implement WP-132 and WP-133 **before** this package (dependency added), so the seeds are
  complete on the first run (the seed is idempotent and would not pick up `owl:inverseOf` later).
- D2: slugs. Decided (human, 2026-11-15, as recommended): `cidoc-crm`, `crmsci`, `crminf`, `crmdig`, `crmarchaeo`, `crmtex`, `cpm` (version not in the slug: newer
  editions arrive through the edition import into the same project).
- D3: the prose `owl:versionInfo` ("RDFs Implementation (February 2024) of CIDOC-CRM 7.1.3"). Decided (human, 2026-11-15, as recommended): keep it as a text in the
  header, shown in `TechnicalDetails`; the release version is the IRI segment.
- D4, decided (human, 2026-11-15, with WP-132 D1): no support for existing data while the app is in development; databases that
  hold KuR without the CRM import are reset (`make db-reset && make demo`), no relinking note in `docs/install.md`.
- D5: tier. The roadmap row says `cheap`, but the package changes `backend/core/services/importers/`, a review path
  (`wp_status.py` would fail). Decided (human, 2026-11-15, as recommended): `strong+review` (fixed here; the roadmap row is updated).

## Human steps
After the batch: `make db-reset && make demo` in the dev database (D4).

## Result
- Importer (`mapping.py`, `owl.py`, `ontology.py`): title falls back to the short name; a prose `owl:versionInfo` gives way to the
  version IRI's last segment (`version_source`, prose kept as header `versionInfo`, new optional `OntologyHeader` field, D3); comments and
  definitions over 10,000 characters are shortened (`shorten`, report `shortened_texts` + `_total`); `resolve` adds `other_version`;
  `link_imports(project, iris)` adds missing releases and updates the stored report entries. The shortened text is still validated by
  `SafeText`/`clean_text`. Edition import needed no change (it reads `result.version` when the file has a versionInfo).
- `ProjectImportService.run(license=…)` and `seed_* --license`: licence when the file states none (the six FORTH files say CC BY 4.0
  only in their comments). `seed_cidoc` (new), `seed_demo` runs it first.
- Frontend: `ResourceFields technicalOnly` (the header's `versionInfo` only under technical details), import summary note for
  `other_version`, report key labels; i18n de + en; OpenAPI regenerated (`OntologyHeader.versionInfo`).
- Note on the acceptance criteria: no file has `dcterms:title`, `dc:title` or `rdfs:label` on its ontology, so CRM's title is its
  short name `cidoc-crm` (language `und`), as task 1 says ("keep it as is"), not "CIDOC CRM".
- Tests: `tests_ontology_import.py` (`TestFallbacks`, other-version import, `link_imports`, upload), `tests_seed_cidoc.py` (new, about 20 s),
  `tests_uri_overlaps.py` (seed_demo now adds the seven projects); vitest `header-panel`, `import-report`.

## Review
2026-11-15, Claude Opus 5.5 (batch review Foundation). Verdict: **pass** after one small fix.
- Fallbacks do not loosen other checks: a prose `owl:versionInfo` without a usable version IRI is still refused; the shortened text goes through the field's `SafeText` validation; other overlong fields are refused. `other_version` resolution only uses releases of visible projects (`_visible`), so no existence leak.
- Seams looked at: `ProjectImportService.run`, `SeedCommand`, `seed_demo`, `link_imports` (adds only projects not imported yet; excludes the project itself), `ProjectConnections` (cycle test), `ImportSummary`, `ResourceFields technicalOnly`, `HeaderPanel`.
- Fixed: `--license` of the seed commands went into the validated header unchecked (operator input, but ADR-0018). Now validated as `HttpUri` before anything is read (`backend/core/management/seed.py`); test `tests_seed_cidoc.py::test_a_licence_that_is_no_web_address_is_refused` fails on the old code.
- Finding (left open): `resolve` treats any IRI below a project URI as another version of it → Q110.
- Note: CRM's title is the short name `cidoc-crm`, as task 1 says (recorded in Result); not a finding.
