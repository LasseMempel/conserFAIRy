# Audit 2026-11 · Test suite (WP-190)

Audit of the test suites at `9661e7f` (2026-11-22; no test and no code changed). Question of the human: are there far too many tests,
some without use any more, some forcing production code to exist only so tests pass? Method: `docs/audit/README.md` § Test pass.
Backend paths are relative to `backend/core/` (`users/` for `backend/users/`), frontend paths to `frontend/src/`.

**Summary.** Not "far too many", but about one test in eight does not earn its place: roughly 160 candidates in about 2,600 tests.
Most are the same behaviour asserted twice, once in a unit test and once at the next layer (service and API; a `lib/` function and the
component around it), and per-endpoint permission matrices that repeat what `tests_permissions_sweep.py` already checks. A smaller
group tests rules ADR-0031 replaced (identifier fields, address following, `replace`, old `<word>/<id>` addresses). About 20 pieces of
production code exist only for tests: optional parameters only tests pass, two `HeaderService` methods and a `lib/tree.ts` function
nothing else calls, a rename branch of `ResourceService.update`, and endpoints the UI never calls. No test was found that forces a wrong
behaviour; the cost is run time and maintenance. Many assertions still compare English `detail` texts although ADR-0027 makes the
code the contract.

## Numbers before
| | Backend | Frontend |
|---|---|---|
| Tests | 1,938 (1,927 passed, 11 strict xfail) in 57 modules, 782 test functions | 655 in 83 files |
| Run time (`make test`, this machine, 14 cores) | 4 min 15 s with coverage contexts; RUNTIME_BACKEND without | 37 s with coverage; RUNTIME_FRONTEND without (vitest only) |
| Slowest | `seed_demo` and CIDOC seed tests, 5–9 s each (8 `seed_demo` runs, a full `seed_cidoc` per test in `tests_seed_cidoc.py`) | `class-graph.test.tsx` 500 classes (2.3 s), `create-project-dialog.test.tsx` (11.7 s per file) |
| Tool signal | 656 of 782 functions cover no production line of their own; 203 are a line subset of another test of their module | 15 files cover no statement of their own; 12 are a statement subset of another file |
| Code only tests reach (tools) | vulture: 22 names, 3 real (the rest Pydantic fields, settings, `getattr`) | knip: 13 exports only tests import, 1 real (`parentsOf`) |

The coverage lists point at pairs to compare, not at verdicts: coverage is dense (API tests run the services), so "no line of its own"
holds for most good tests too. Every finding below was read in the test and in the production code it reaches.

| Class | Backend | Frontend | Total |
|---|---|---|---|
| Delete (replaced behaviour, unreachable, duplicate) | 22 | 13 | 35 |
| Merge (same behaviour at two layers, near-copies) | 31 | 27 | 58 |
| Rewrite (implementation instead of behaviour; English text instead of code) | 23 | 21 | 44 |
| Production code only tests reach | 13 | 8 | 21 |
| Slow without need (repeated seeds) | 5 groups | – | 5 |

The counts are single findings; the tables below group related ones into one row (B1–B35, I, S, P, F1–F29).

## Most significant
1. **Permission matrices repeat the sweep.** `tests_permissions_sweep.py` checks the denied side of every path operation (strangers,
   viewers, anonymous); per-endpoint matrices over 7 actors × 2 visibilities assert those cells again, some whole tests only those
   (B4–B10). Whether the sweep may count as the "denied" half of AGENTS.md's permission-test rule is Q160.
2. **Replaced rules still tested (ADR-0031).** Identifier changes "keep the address" (B1), the removed `replace` route (B2),
   "slug changeable until the first release" (B12), `{word}` absent in profiles (B14, F3, F5), and links to `<word>/<id>` record
   addresses that lead to Not Found today (F22).
3. **`ResourceService.update(new_local_id)`** (`services/resources.py:120,133`, `schemas/resources.py:20` `ResourceUpdate.local_id`,
   `api/resources.py:156`): the rename branch of the time before ADR-0031; no test and no caller sends it (P3).
4. **`HeaderService.in_scheme` / `top_concepts`** (`services/headers.py:97,102`): "for exports", but no exporter calls them; only
   `tests_schemes.py` does (P1). **`lib/tree.ts` `parentsOf`** has no reader but its test (P11).
5. **Optional parameters only tests pass**: `NotationGenerator.generate(reserved=)`, `GraphService.ancestors(external=)`,
   `RdfReader(max_bytes=)`, `GraphService.incoming(groups=, per_group=)`, `one_form(**extra)`, `class_form(class_uri)`,
   `mergeRecords(structure?)`, the `current` theme prop of five components, `ConceptTable` `mayEdit?` (P4–P10, P12–P15).
6. **Endpoints without a UI reader**: `PATCH /projects/{slug}`, `DELETE /projects/{slug}/imports/{project}`, `GET …/profile/schema`
   (only the default class form) and the `type`/`q`/`status=deprecated` parameters of the record list (Q157).
7. **English text where codes exist (ADR-0027)**: about 40 assertions on `detail`, `errors[0]` or `match="…"`
   (B33–B36, R-rows), including `tests_imports.py` strictness cases that are the same inputs as `tests_error_codes.py` with codes (B15).
8. **The same behaviour in a `lib/` test and a slow component test**: graph cap (500 classes, the slowest frontend test), move,
   ontology relations, table view storage, version suggestion, the five API error tests of `create-project-dialog` (F8–F21).
9. **Slow seeds**: `seed_demo` runs 8 times, `seed_cidoc` once per test in `tests_seed_cidoc.py`, CRM seeds per test in
   `tests_ontology_checks.py` and `tests_release_chain.py`, the thesaurus 6 times (S1–S5): about a minute of the backend run.
10. **Copied test infrastructure**: the autouse `_offline(no_network)` fixture in 27 modules (two parser modules lack it), four
    identical `records()` helpers, three RecordForm harnesses and six `record()` factories in the frontend (I1–I4).

## Findings: backend records, forms, exports (→ WP-195)
| # | Class | Test | Reason |
|---|---|---|---|
| B1 | delete | `tests_record_notations.py:64`, `tests_record_notations.py:69` | Guard the ADR-0028 § 2 rule "address follows the identifier" that ADR-0031 replaced; `update` takes no local id |
| B2 | delete | `tests_record_notations.py:128` | Route removed (ADR-0031 § 4) |
| B3 | delete | `tests_record_notations.py:134`, `tests_record_notations.py:36` | Same as the `object/K7P2QX` case of `tests_record_classes.py:206` and `tests_record_classes.py:52` |
| B4 | delete | `tests_link_inheritance.py:174` | Same Q129 rule as `tests_record_notations.py:84` |
| B5 | delete | `tests_link_inheritance.py:227`, `tests_link_inheritance.py:233` | Same as `tests_projects.py:37` and `tests_projects.py:200` |
| B6 | delete | `tests_record_locks.py:101` (and the module docstring) | Asserts WP-075 D2 "type follows the pin", replaced by ADR-0028 (`record_revalidation.py` docstring); counts UPDATE statements; recompute covered in `tests_records.py`, `tests_record_classes.py` |
| B7 | delete | `tests_profile_schema.py:312`, the `cfy:word` assert of `tests_profile_schema.py:330` | Round trip asserted three times; no writer emits `cfy:word`/`identifierField` any more (ADR-0031 § 3) |
| B8 | delete | the `"word"` case and `"root_class" not in body` of `tests_profiles.py:470` | Absence of shapes ADR-0028/0031 removed; extra keys are refused by `extra="forbid"` anyway |
| B9 | merge | `tests_records.py:127` + `tests_records.py:188` | Same setup and Conflict; assert `record.does_not_fit` instead of the English prefix |
| B10 | merge | service/API pairs in `tests_records.py` (stale update `current` body, structure error) and `tests_record_links.py` (`record.referenced`, `linked`) | Same outcome at two layers |
| B11 | merge | WRITERS matrices on record POST/PUT/DELETE in `tests_records.py:249`, `tests_record_classes.py:192`, `tests_record_notations.py:121`; pin matrix in `tests_records.py::test_api_dry_run` and `tests_profiles.py:508` | Near-copies, one parametrized test each |
| B12 | merge | bad record path in `tests_records.py`, `tests_record_classes.py`, `tests_record_notations.py`; `pinned_profile.class_forms` twice; schema ETag 304 twice; search "name or notation" in `tests_record_classes.py:78` and `tests_record_search.py:159` | Same rule in two or three modules |
| B13 | merge | deprecated record read-only: `tests_record_notations.py:75` + `tests_link_inheritance.py` (deprecate refused); resources route closed for records in `tests_record_locks.py` and `tests_link_inheritance.py:203` | One rule, parametrize by operation; assert `resource.records_only` |
| B14 | merge | export/shacl READERS matrix in `tests_record_classes.py::test_reads` and `tests_exports.py`; SHACL pointers at service and API (`tests_exports.py`); namespace/minting pairs in `tests_identifiers.py`; `tests_upgrades.py` `missing[].fields` twice; record search visibility at two layers | Same assertions twice |
| B15 | rewrite | `tests_exports.py:109` (`RecordRdfWriter._ranges`), `tests_exports.py:174` (private `_literal`), `tests_entry_connections.py:221` (counts `RecordNames` constructions), `tests_record_search.py` (asserts `GROUPS` constant) | Private names and internal counts instead of the exported graph or the response |
| B16 | rewrite | `tests_exports.py`: re-implemented back-reference lookup, `pytest.raises(Exception)`, `local_id.replace("/", "-")` (left over from `<word>/<id>`); `builder.tree.root.ordered()` in `tests_profile_schema.py` | Implementation details and an old address form |
| B17 | rewrite | English texts: `tests_profiles.py` (needles in about ten asserts), `tests_profile_schema.py` (`match="structure"`), `tests_identifiers.py:47` (`"free notation"`), `tests_fields.py`, `tests_records.py` (`errors[0].startswith`) | ADR-0027: the codes exist (`record.structure`, `resource.notation_exhausted`, `text.invisible_characters`, `profile.*`) |

## Findings: backend projects, imports, ontology, releases, permissions, users (→ WP-196)
| # | Class | Test | Reason |
|---|---|---|---|
| B18 | delete | `tests_releases.py:160` | Framed on "slug changeable until the first release" (ADR-0002), replaced by ADR-0031 § 2; both halves exist with codes in `tests_error_codes_services.py` |
| B19 | delete | `tests_projects.py:237` | Same as `tests.py:8` |
| B20 | delete | `tests_schemes.py:99` (14 cases) | Same endpoint and expectation as the PATCH row of `tests_projects.py:37` |
| B21 | delete | `tests_resource_locks.py:83`, `tests_resource_query.py:184` | Same permission path as `tests_resources_api.py:47` / `tests_resources_api.py:38` |
| B22 | delete | `tests_inverses.py:149`, `tests_release_chain.py:216`, `tests_uri_overlaps.py:304`, `TestApi.test_anonymous_is_denied` in `tests_imports.py:290` and `tests_ontology_import.py:439` | Only sweep cells (strangers, viewers, anonymous writes) |
| B23 | delete | `tests_ontology_import.py:298`, `tests_ontology_import.py:303` | The shared `RdfReader` is tested in `tests_imports.py::TestParserSecurity` (keep `owl:imports` never fetched, ontology-specific) |
| B24 | delete | `tests.py:47` | Tests allauth's own endpoint; the app never calls it |
| B25 | delete? | `tests_schemes.py:35`, `users/tests.py:140` | Data migrations of pre-WP-027 / WP-108 rows a fresh database never has; slow (`transaction=True`, migrate back and forth). Q159 |
| B26 | merge | `tests_imports.py:114` (10 cases), `tests_imports.py:74`, `tests_imports.py:81`; `tests_ontology_import.py:278` | 9 of 10 inputs are `TestImporterCodes` in `tests_error_codes.py`, here matched by English needles |
| B27 | merge | 413 import in `tests_limits.py` and `tests_imports.py:308`; released project not deletable ×3; last owner ×3 (`tests_projects.py::TestLastOwner`, `tests_error_codes_services.py`, `tests_organisation_projects.py`); namespace/URI fixed in `tests_schemes.py` and `tests_error_codes_services.py`; release refusals in `tests_releases.py::TestService` and `tests_error_codes_services.py` | Same outcome at service and API layer |
| B28 | merge | CSRF: `tests_projects.py:218`, `tests_organisations.py`, `tests_imports.py:337` | One sweep-style test over all unsafe operations would replace three copies |
| B29 | merge | `tests_schemes.py` `TestScheme` / `TestOntologyHeader` (stale, frozen, view/update matrices) | Near-copies; parametrize over scheme and header |
| B30 | merge | `tests_resources_api.py:163` (14 cases) | Same PUT permission as `test_write_matrix`; keep one allowed/refused pair for "type unchanged" |
| B31 | merge | `require_e2e_allowed` in `tests_e2e_database.py:33` and `tests_e2e_session.py`; `UriBuilder.parse` tables in `tests_platform_uris.py` and `tests_organisation_projects.py`; registry `csv_header` in `tests_resources_service.py` and `tests_resources_api.py` | Overlapping tables |
| B32 | merge | 7 actors × 2 visibilities matrices in `tests_projects.py`, `tests_releases.py`, `tests_resources_api.py`, `tests_schemes.py`, `tests_ontology_reuse.py` | 6 of 14 cells are sweep cells; contributor/editor/owner/superuser stay (Q160) |
| B33 | rewrite | `tests_projects.py:152`, `tests_platform_uris.py` (`PLATFORM_KEPT` text), `tests_resources_api.py` (`errors == ["broader: …"]`), `tests_resources_service.py`, `tests_version_iris.py`, `tests_error_codes.py` (exact `detail`/`item.text`) | English text where the code is the contract (ADR-0027) |
| B34 | rewrite | `pytest.raises(…, match="read-only" / "deprecate" / "release" / "Remote JSON-LD" / "hierarchy")` in `tests_imports.py`, `tests_ontology_import.py`, `tests_releases.py`, `tests_resources_service.py` | Assert `exc.value.code` |
| B35 | rewrite | `users/tests.py` calls `OrcidSocialAccountAdapter._sync`; `tests_property_candidates.py:89` mutates `checker.chain.rows`; `tests_limits.py` counts `record_export.validate` calls; `django_assert_num_queries(1)` in `tests_organisation_projects.py`; an unasserted `print` timing in `tests_release_chain.py` | Private names, internal counts |

## Findings: backend test infrastructure and run time (→ WP-197)
| # | Class | Where | Reason |
|---|---|---|---|
| I1 | merge | autouse `_offline(no_network)` in 27 modules | One autouse `no_network` in `core/conftest.py` (parsers never fetch, ADR-0018); `tests_profile_roundtrip.py` and `tests_identifiers.py` run parsers without it |
| I2 | merge | `records(things, actor)` ×4, `records(project, user)` ×2, `warned()` ×2, `URL` ×4, `documentation()` ×3, `READERS` in `tests_exports.py`, `EX`/`CRM`/`XSD`/`field()` in `tests_profile_schema.py`; local `setup`/`ontology` fixtures shadowing the conftest ones | Into `core/testing/` (WP-147 started it) |
| S1 | slow | `tests_demo.py` (5 tests, 8 `seed_demo` runs with `tests_seed_cidoc.py::test_kur_builds_on_crm_after_seed_demo` and `tests_uri_overlaps.py::TestSeeds`) | Read-only tests can share one module-scoped run; keep one double run for idempotency |
| S2 | slow | `tests_seed_cidoc.py:37`: full `seed_cidoc` per test (3.3–3.5 s setup × 5) | Module-scoped seed |
| S3 | slow | `tests_ontology_checks.py:28` (CRM + CRMsci, 1.4 s per test, about 20 tests) and `tests_release_chain.py:53` | Module-scoped seed |
| S4 | slow | thesaurus seed in `tests_imports.py` (twice), `tests_editions.py`, `tests_sources.py`, `tests_uri_overlaps.py` | Share one; idempotency is already shown by `seed_demo` |
| S5 | keep | `tests_identifiers.py:34` (6.4 s) | Fine as a uniqueness guard; 1,000 would do (note for WP-197, not a finding of its own) |

## Findings: backend production code only tests reach (→ WP-198, +review)
| # | Code | Reached by | Reason |
|---|---|---|---|
| P1 | `services/headers.py:97,102` `HeaderService.in_scheme`, `top_concepts` | `tests_schemes.py:252` | "for exports", but no exporter calls them; delete with the test (WP-036 builds its own when it writes `skos:hasTopConcept`) |
| P2 | `services/identifiers.py:33` `generate(reserved=)` | `tests_identifiers.py`, `tests_error_codes_services.py` | No caller passes it; the "rest of an import batch" in the docstring does not exist (`rng` stays: a test seam for collisions) |
| P3 | `services/resources.py:120,133` `update(new_local_id)`, code `resource.id_fixed`; `schemas/resources.py:20` `ResourceUpdate.local_id`; `api/resources.py:156` | nothing (no test, no UI) | Rename-era leftover; ADR-0031 has no rename. API change: `make api` |
| P4 | `services/graph.py:59` `ancestors(external=)` | `tests_ontology_import.py:509` | Only the test passes it; `sources/internal.py` uses the default |
| P5 | `services/importers/rdf.py:43` `RdfReader(max_bytes=)` | `tests_error_codes.py`, `tests_imports.py` | Production uses the setting; tests can use `override_settings` |
| P6 | `services/graph.py:101` `incoming(groups=, per_group=)` | `tests_entry_connections.py` | Only defaults in production |
| P7 | `schemas/profiles.py:248,255` `class_form(class_uri)`, `one_form(**extra)` | – | No caller passes either |
| P8 | `services/identifiers.py:124` `UriBuilder(base_uri)` | `tests_identifiers.py` | Production always calls `UriBuilder()`; tests can use `override_settings` |
| P9 | `schemas/profiles.py:62-63,124-127` plain-string options "stored before WP-069" | `tests_profile_schema.py` (`FIELDS`), `tests_profiles.py` | Compatibility for old stored profiles; only test data uses it (Q159) |
| P10 | `core/management/e2e.py:41` guard for a name without `_e2e` | `tests_e2e_database.py:25` | Unreachable through the constructor; defensive (keep, low) |
| – | endpoints and parameters without a UI reader | `tests_projects.py`, `tests_schemes.py`, `tests_ontology_reuse.py`, `tests_profile_schema.py`, `tests_record_classes.py` | Q157 |

## Findings: frontend records, forms, designer, projects, imports (→ WP-199)
| # | Class | Test | Reason |
|---|---|---|---|
| F1 | delete | `components/records/record-classes.test.tsx:238` | Same flow and assertion as the reference test of `record-form.test.tsx` |
| F2 | delete | `components/records/record-classes.test.tsx:113` | Tests the router's catch-all for a route ADR-0031 removed |
| F3 | delete | `components/profile-editor/class-form-settings.test.tsx:107` and its `IDENTIFIER` candidate | Absence of ADR-0031 § 3 UI; its no-technical-text check is repeated by the next test on the same panel |
| F4 | delete | `components/records/record-notation.test.tsx:97` | Guard against address following (ADR-0031); "published" is never set up |
| F5 | delete | `components/profile-editor/class-forms-designer.test.tsx:145` | The generated types already forbid `word` |
| F6 | delete | `components/records/record-notation.test.tsx:82` | Same as the first test of `record-classes.test.tsx` (which also holds the tier-1 check) |
| F7 | merge | RecordForm harness copied in `record-form.test.tsx`, `record-picker.test.tsx`, `record-classes.test.tsx`; `record()` factory ×6, `PINNED`/`doc()`, `<Routes>` wrappers | Into `src/test/` |
| F8 | merge | own record pick `{ref}` + `searchRecords` args in `record-classes.test.tsx` and `components/record-form/record-picker.test.tsx:76`; "Use this address" `{uri}` in `record-form.test.tsx` and `record-picker.test.tsx` | Same behaviour in two files |
| F9 | merge | `components/records/records.test.tsx:192` | Repeats `record-form.test.tsx` (read-only links) and `connections-section.test.tsx` |
| F10 | merge | no-technical-text checks on the same record page ×3 (`records.test.tsx`, `record-classes.test.tsx`, `linked-lists.test.tsx`) and the same designer view ×3 (`profile-designer`, `class-form-settings`, `class-forms-designer`) | ADR-0023 wants one per screen, not three |
| F11 | merge | `createRecord` body in `records.test.tsx` and `record-classes.test.tsx`; browser draft in `components/records/records.test.tsx:424` vs `record-versions.test.tsx`; replaced record read-only in `components/records/record-notation.test.tsx:106` vs `deprecate-record.test.tsx` | Covered elsewhere |
| F12 | merge | term relation → "Terms" group ×3 in `add-field-dialog.test.tsx`; "no edit controls" for frozen owner / contributor / viewer in `profile-designer.test.tsx` and `add-field-dialog.test.tsx` | `it.each` |
| F13 | merge | five server-error tests in `create-project-dialog.test.tsx` and three in `import-flow.test.tsx` | Re-test `toProblem`/`needsAlert` of `lib/api-errors.test.ts`; keep one wiring test per form (slowest file, 11.7 s) |
| F14 | merge | `ReleaseList` tested in `records.test.tsx`, `profile-designer.test.tsx`, `edition-dialog.test.tsx`; `MakeCopyDialog` in `profile-designer.test.tsx`; members part of `organisation-view.test.tsx` twice | One file next to the component |
| F15 | rewrite | `components/connections/connections-section.test.tsx:59` and the `object/1`, `vase/7`, `doc/other` fixtures of `records.test.tsx` | Assert links in the `<word>/<id>` form ADR-0031 removed (they lead to Not Found); use notations |
| F16 | rewrite | `identifier: "INV-1"` in `linked-lists.test.tsx`, a `dcterms:identifier` field in `class-form-settings.test.tsx`, UUID record id in `record-versions.test.tsx` | Leftovers of identifier fields and UUID addresses |
| F17 | rewrite | `components/projects/project-list.test.tsx:33`, `components/imports/import-flow.test.tsx:58` | Titles promise cases the tests do not run |
| F18 | rewrite | `recordSchema` call counts in `record-versions.test.tsx`; `getQueryState().isInvalidated` in `linked-lists.test.tsx`; `.closest("div")`, `.closest("li")`, `[data-state=closed]`, `[data-slot=alert-title]`, `.parentElement` in `record-form`, `setup-wizard`, `ontology-upgrade`, `edition-dialog`, `import-flow`; exact `profileProperties` query objects in `add-field-dialog.test.tsx`; `record-form/use-item-keys.test.ts` (React key bookkeeping) | Internals and DOM structure instead of roles and visible state |

## Findings: frontend ontology, vocabulary, resources, lib, themes (→ WP-200)
| # | Class | Test | Reason |
|---|---|---|---|
| F19 | delete | `components/ontology/class-graph.test.tsx:132` | Same as `lib/ontology-graph.test.ts:150`; the slowest frontend test (renders 500 classes) |
| F20 | delete | `components/vocabulary/concept-table.test.tsx:196` | Same as `lib/table-view.test.ts:65` |
| F21 | delete | `components/project/publish-version-dialog.test.tsx:30` | A case of `versions.test.ts`; the wiring is the test before |
| F22 | delete | `components/values/values.test.tsx:24`, `components/vocabulary/concepts-view.test.tsx:77`, the `querySelector("b")` line of `components/problem-alert.test.tsx:30` | Only an `italic` class or a repeated assertion; covered by `lang.test.ts`, `values.test.tsx` |
| F23 | merge | `components/ontology/class-graph-connect.test.tsx:312` (= `ontology-relations.test.ts`), `components/ontology/class-graph-connect.test.tsx:170` and `components/resources/tree-move.test.tsx:211` (= `move.test.ts`), node-set parts of three `class-graph.test.tsx` tests (= `ontology-graph.test.ts`) | Keep the UI part, drop the repeated lib assertion |
| F24 | merge | `value-type-choice.test.tsx`: SKOS/E55 pair, ticked with/without CRM pair, five XSD types rendered as `ResourceDetail` (9.3 s file) | `it.each`; the type → range table belongs to `value-types.test.ts` |
| F25 | merge | footer links in `privacy-link.test.tsx`, `branding.test.tsx` and `privacy-route.test.tsx`; "imported (read-only)" in `resource-detail.test.tsx` and `resource-edit.test.tsx`; storage round trip in `concept-table.test.tsx` and `table-view.test.ts`; unverified/free-text badges in `vocabulary-picker.test.tsx` | Same assertion in two or three files |
| F26 | rewrite | `components/ontology/class-graph.test.tsx:148` (`line-clamp-2`, `rounded-2xl`, px height), `line-through` in `resource-tree.test.tsx`, `italic` in `values.test.tsx` | CSS classes; an sr-only text or `title` exists |
| F27 | rewrite | `components/vocabulary/editable-cell.test.tsx:164` (spies `invalidateQueries` and calls its predicate), `listResources` call kinds in `class-graph.test.tsx`, "fetched again" call counts in `resource-menu`, `class-graph-connect`, `tree-move`, `editable-cell`; `getResource` last call as "opens it" in `builds-on`, `resource-edit` | Assert the shown data |
| F28 | rewrite | `components/ontology/property-table.test.tsx:58` (renders 503 rows to test paging) | A hook concern: one `renderHook(useAllResources)` |
| F29 | rewrite | `setTimeout(r, 0)` waits in `publish-version-dialog.test.tsx` and `value-type-choice.test.tsx`; `console.error` spies in `editor-context.test.tsx` | Timing and developer guards |

## Findings: frontend production code only tests reach (→ WP-201)
| # | Code | Reached by | Reason |
|---|---|---|---|
| P11 | `lib/tree.ts:66` `parentsOf` | `lib/tree.test.ts` | No other reader |
| P12 | `lib/api-errors.ts:130` `codedItems` | nothing | Dead since the designer's word/identifier errors went (WP-188) |
| P13 | `lib/record-merge.ts:61` `mergeRecords(structure?)` | `record-merge.test.ts` "without a schema…" | The only caller always passes a schema |
| P14 | `current?: Theme` on `AppFooter`, `AppTile`, `SiteHeader`, `PrivacyPage`, `PrivacyLink`; `applyTheme(root)` | `branding.test.tsx`, `privacy-*.test.tsx` | Production never passes them (`privacy-route.test.tsx` shows the `vi.mock("@/themes")` alternative) |
| P15 | `components/vocabulary/concept-table.tsx` `mayEdit?` (default `() => false`) | `concept-table.test.tsx` | The only caller always passes it |
| P16 | `components/privacy/privacy-text.tsx:44` `data-placeholder`, `components/ontology/class-node.tsx:40` `data-testid` | `privacy-text.test.tsx`, `class-graph.test.tsx` (F26) | Test hooks in markup; query by text/role |
| P17 | `App.tsx` named `App` export next to the default; `parseView` export | tests only | Keep one export; test `parseView` through `readTableView` |
| P18 | 16 superfluous `export` keywords (used only in their own file: `SHOWN`, `REPORT_KEYS`, `MAX_INLINE_DEPTH`, `DEFAULT_LEVELS`, `entryOf`, `SEARCH_MIN`, `MAX_PAGE`, `CSRF_COOKIE_NAME`, `RDF_FORMATS`, `LABEL_LINES`, `GRAPH_DEFAULTS`, `inversePairs`, `ORCID_PATTERN`, `SLUG_PATTERN`, default exports of `auth-callback`/`auth-error`) | – | knip; no test involved, cleanup only |

Kept on purpose (knip listed them): `translateCode`, `labelLines`/`nodeHeight` (STATUS ties them to `class-node.tsx`), `movedData`,
`DEFAULT_VIEW`, `XSD`, `SKOS_CONCEPT`, `brandLogo`, `resolveTheme`, `VERSION_PATTERN` (its test compares it with the OpenAPI pattern):
used inside their module, and testing a pure helper directly is fine. The strict xfail markers of audit 2026-11 are open findings.

## Where each finding went (2026-11-22)
The rows live in `docs/roadmap.md` § Test audit 2026-11 follow-ups; none is in the queue yet (next Prepare, AGENTS.md § Batch cycle 1).

| Finding | Goes to |
|---|---|
| B1–B17 | WP-195 |
| B18–B35 (B25 after Q159, B32 after Q160) | WP-196 (+review: `backend/users/`, permission tests) |
| I1, I2, S1–S5 | WP-197 |
| P1–P10 (P9 after Q159) | WP-198 (+review: `backend/core/api/`, importers) |
| F1–F18 | WP-199 |
| F19–F29 | WP-200 |
| P11–P18 | WP-201 |
| Endpoints and list parameters without a UI reader | Q157 |
| "Own ID" references (`{identifier}`, `records/identifiers`) next to ADR-0031 § 3 | Q158 |
| Data-migration tests and pre-WP-069 option shapes | Q159 |
| Sweep as the denied half of the permission-test rule | Q160 |
