# WP-117: Sort and filter the resource list (API for the concept table)

Status: done

Tier: strong+review   ·   Depends on: WP-021, WP-111   ·   Size: S (one commit series)

## Goal
`GET /api/projects/{slug}/resources` sorts by any stored registry property of the type and filters by missing value, status and
branch, server-side, so the concept table (WP-032) works on vocabularies with 50 000 concepts. `q` matches the type's label property,
so classes and properties are searchable too (Q89). Split from WP-032 (2026-11-13, Q38).

## Read first
`backend/core/api/resources.py` (`list_resources`, `_hierarchy`); `backend/core/schemas/registry.py` (`PropertyRegistry.properties`,
`label_property`, `hierarchy_property`); `backend/core/services/graph.py` (`GraphService.descendant_ids`);
`backend/core/models/resources.py` (`label_text`); `docs/adr/0015-graph-queries.md` § Decision; `docs/adr/0018-user-input-and-output-encoding.md` § Decision; `docs/open-questions.md` Q89.

## Seams
- Frontend readers of the list: `useResourcePage` (concept table), `useAllResources` (property table, reference search) → parameters are
  optional, default order stays `local_id`; their tests stay green.
- Graph traversal stays in `GraphService` (ADR-0015): `under` uses it, not a new query in the view.
- Sorting on JSONB keys only through the ORM (`KeyTextTransform`/`KT`), key names only from the registry, never from raw input
  (ADR-0018); test with an unknown key → 422 coded.
- Other projects' readers see only released content (Q81/Q82) → the list endpoint's existing visibility rules unchanged; test.

## Tasks
1. Query parameters: `sort` (`code` or a stored registry property name of `type`, `-` prefix descending; language maps sort by
   `lang`, falling back to any language; `local_id` as tie-break), `lang` (`LANG_TAG`), `missing` (property name: value absent or empty),
   `status` (`active`|`deprecated`, the `Resource.status` column), `under` (local id: all descendants via
   `GraphService.descendant_ids`, the entry itself excluded; depth capped at `MAX_DEPTH` = 50 like every traversal, D2).
2. `q` matches `registry.label_property(type)` (falls back to `prefLabel` when no `type`) and the code; closes Q89. Use the indexed
   expression `models.resources.label_text(key)` with `contains` on the lowercased term (today the view uses `icontains` on
   `data__prefLabel`, which bypasses the trigram index of WP-018); an index for `label` is a migration in this package if the plan shows a seq scan on 50 000 rows.
3. Move the filter building into a `ResourceQuery` class in `services/` (the view stays thin).
4. `make api`; `docs/STATUS.md`; `CHANGELOG.md`; Q89 → `docs/archive/decided-questions.md`.

## Acceptance criteria
- `sort=-definition&lang=en` returns concepts by English definition descending; empty values last (test).
- `missing=definition` returns concepts without a definition in any language (test).
- `under=<id>` returns the branch below it; a chain deeper than `MAX_DEPTH` returns its first 50 levels and answers (test).
- `type=owl:Class&q=Object` finds classes by `label` (test).
- Unknown `sort`/`missing` property → 422 with a code; anonymous on a private project → 404 (permission tests allowed and denied).

## Tests required
pytest: each parameter, combinations with paging (`count` matches the filter), invalid keys, permission tests.

## Out of scope
UI (WP-032); filters on values other than "missing"; saved views on the server.

## Review focus
No raw key names reach SQL; `under` cannot reach resources of other projects.

## Decisions
Decided (human, 2026-11-13): all as recommended.
- D1 Server-side sort and filter (not in the browser: a 50 000-concept vocabulary would load every concept's full data). Decided: yes.

Decided (human, 2026-11-13):
- D2 `under` uses `GraphService.descendant_ids` with its existing cap `MAX_DEPTH` = 50 (the earlier "1 000 levels" criterion
  contradicted the code). Decided: keep the cap (no real vocabulary is 50 levels deep).

## Review
2026-11-13 · Claude Opus 5.5 (batch Editing 3; only WP-117 has a `review` tier; diff since `reviewed`; `docs/review-checklist.md`) ·
`make tested` confirmed the batch-end run; after the fix: `tests_resource_query`, `tests_resources_service`, `tests_sources`,
`tests_ontology_import` (121 passed), `ruff check .` clean.

1. **Fixed**: `backend/core/services/graph.py:20` (`_DESCENDANTS_SQL`): the recursive CTE used `UNION ALL`, so an entry with several
   parents was visited once per path. `under` lets anyone who can read a public project run the query, and an editor can create a
   polyhierarchy that never finishes: 30 levels × 2 entries, each below both entries above, means 2^30 paths. The old code ran past a 5 s
   statement timeout; without one, a database worker stays busy. Now `UNION`: one row per (entry, depth), at most entries × `MAX_DEPTH`.
   Test: `test_under_visits_each_entry_once_in_a_polyhierarchy` (times out on the old code, 0.3 s now). The same `UNION ALL` in
   `_ANCESTORS_SQL` predates this package → Q100.
2. Open (Q99): `q` uses `label_text` = the whole language map cast to JSON text, so it also matches the language keys and JSON syntax
   (`q=de` finds every entry with a German label). This predates the package (old `icontains`, `InternalAdapter`). The `OR` with the code
   prefix also stops the planner from using the trigram index: a sequential scan of 50 000 concepts takes 28 ms (EXPLAIN ANALYZE in the
   review session). Acceptable now. No `label` index is needed, because class and property searches use `resource_project_type` (task 2).
3. Note (Q99): `missing` does not count a language map with only empty strings (`{"en": ""}`; `ShortText` allows `""`). Sorting by a
   reference (`broader`) orders by its JSON text, so by the parent's code, not its label.
4. Checked, no finding: property names reach SQL only after the registry lookup (`_property`) and the `^[A-Za-z][A-Za-z0-9_]*$`
   pattern; JSON keys and `lang` are bound parameters (`KeyTransform`); `_AnyLanguage` has a constant path. `under` filters the
   descendant ids by the project (test with a foreign link). Visibility goes through `_project` unchanged; permission tests cover all
   actors on private and public projects. Errors are coded (ADR-0027). The page is sliced and counted in SQL. ninja falls back to
   `len()`, because `DescribedPage` has no `.all()`.
   Seams opened: `GraphService.descendant_ids` (other reader: `sources/internal.py:74`, gets faster with the same result),
   `ResourceService.describe` (`_out`), `label_text` (`internal.py:80`), `frontend/src/hooks/use-resources.ts` (`useResourcePage`
   passes the new parameters; `useAllResources` unchanged). No write path in this package.

5. Note (not WP-117): the full suite hung intermittently in `test_seed_thesaurus_search_speed_and_full_path` (released-concept
   lookup without table statistics). The test now runs `ANALYZE` after seeding; the production side is Q101.

Verdict: **pass** (finding 1 fixed in the review session; 2–3 are open question Q99, the ancestor CTE is Q100).

## Human steps
None.
