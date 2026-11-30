# WP-234: Documentation graph: any number of steps and the whole project

Status: done

Tier: strong+review   ·   Depends on: WP-042, WP-231   ·   Size: M (one commit series)

## Goal
The person chooses how many steps around the selected record the documentation graph shows (1, 2, 3, … or "All"), and can show
the whole project at once (every record and what it links to) instead of one neighbourhood; a larger node cap keeps that usable.

## Read first
- `docs/work-packages/WP-042-resource-neighbourhood.md` § Tasks 1–3, § Review focus
- `docs/work-packages/WP-231-documentation-graph.md` § Decisions, § Result
- `backend/core/services/graph.py` (`GraphService.neighbourhood`, `_Rings`), `backend/core/services/neighbourhood.py` (`NeighbourhoodService.of`)
- `backend/core/api/graph.py` (`entry_graph`)
- `frontend/src/components/graph/focus-bar.tsx` (`FocusBar`, `DEPTHS`), `frontend/src/hooks/use-graph-focus.ts` (`Depth`)
- `frontend/src/hooks/use-neighbourhood.ts` (`useEntryGraphFocus`)

## Seams
- Data model graph (`useGraphFocus`, class pages) shares `FocusBar` and `Depth`: its steps selector changes with it (D4);
  `graph-view.test.tsx` and the class graph tests.
- Records graph cache: queries are keyed by slug, id, depth; "whole project" is a new key; `invalidateGraphs` must still match it
  (record save refetches all graphs) — `record-graph.test.tsx`.
- Outer projects (a term's graph): whole-project mode only for the documentation project itself; around another project's entry
  the rule of WP-231 stays — `tests_neighbourhood.py`.

## Tasks
1. `graph.py` is at 292 lines: first move `_Rings` and the neighbourhood SQL into `core/services/graph_rings.py` (separate commit,
   no behaviour change).
2. `GraphService.neighbourhood(starts, visible, depth, cap)`: several start entries (the whole project = all its active records as
   ring 0); the ring walk already stops when no new entries appear, so "All" = `GraphService.MAX_DEPTH`.
3. `NeighbourhoodService.of`: `depth` up to `MAX_DEPTH` (50); `id` optional → whole project (D2); cap 500 (D3); a whole project over
   the cap answers "too large" with the start record of D6 instead of a cut picture (D5).
4. API `GET projects/{slug}/graph?id=&depth=`: `depth` 1–50, `id` optional; update `openapi/app.json` (`make api-check`).
5. Frontend: `Depth` becomes a number; `FocusBar` shows the steps selector per D1 and "All"; `useEntryGraphFocus` gets the
   "whole project" state (no focus, trail empty) and the start choice of D5; i18n de + en.
6. Truncation note says what was cut and how to see more (fewer steps, a filter of WP-235).

## Acceptance criteria
- Steps 3 and "All" reach entries 3 and n links away; "All" stops at the cap with the note.
- Whole project shows records that are not linked to each other (Bad Dürkheim: 3 sites and 2 institutions all visible).
- Unreadable projects still leak nothing (names, counts, `truncated`) in both modes; query count per ring stays constant.

## Tests required
- `tests_neighbourhood.py`: depth 3 and "All", whole project, cap, private project denied (404) and readable allowed, leak test
  for whole-project mode, query count per ring.
- `record-graph.test.tsx`: steps selector, "All", whole project, refetch after save; class graph tests stay green.

## Out of scope
Sidebar, class filters, hiding terms (WP-235, WP-236). Layout engine changes. Data model graph features beyond the shared selector.

## Review focus
Whole-project mode must not expand entries of other projects nor count unreadable incoming rows; cap enforced server-side for
every depth (no unbounded response); `depth`/`id` validation.

## Decisions
- D1 **Steps selector.** (a) buttons 1 · 2 · 3 · All, with "All" walking until nothing new appears; (b) a number field 1–50 plus
  "All"; (c) a slider. Recommendation (a): one click, and beyond 3 steps "All" is nearly always the same picture. **Decided 2026-11-27 (human): (a).**
- D2 **Whole project.** (a) an own button "Whole project" next to the steps: no record in the middle, every record and its links;
  (b) only "All" around the selected record: records not connected to it (another site) never appear together. Recommendation (a). **Decided 2026-11-27 (human): (a).**
- D3 **Node cap.** Today 150 nodes. What is cut stays as today: rings nearest the selected record first, the ring that crosses the
  cap is cut (no extra computation; whole project: see D5). Measured layout time (dagre, as used now, Node on the dev machine,
  2026-11-27): 150 nodes 0.2 s, 500 nodes 1.2 s, 1000 nodes 4.8 s, 2000 nodes 20 s; the page is frozen meanwhile; drawing itself is
  not the limit. (a) 500: about a second; (b) 1000 with the layout moved off the page (a Web Worker): the page stays usable but the
  picture still takes ~5 s, about +100 lines; (c) keep 150. Recommendation (a): beyond a few hundred nodes the labels are unreadable
  at full view anyway, so the filters (WP-235) help more than a higher cap. **Decided 2026-11-27 (human): (a) 500.**
- D4 **Data model graph.** The selector is shared: (a) the class graph gets 1 · 2 · 3 · All too (it already has "show all");
  (b) keep 1 · 2 there (a second selector variant). Recommendation (a). **Decided 2026-11-27 (human): (a).**
- D5 **How the graph starts, and whole project above the cap.** In whole-project mode there is no middle, so a cut would drop
  arbitrary records. (a) the graph asks for the whole project first; if it fits under the cap it is shown, else the server says so
  and the graph shows the last changed record with 2 steps and a note "too large to show at once: pick a record or hide classes";
  "Whole project" then stays available but shows the same note instead of a cut picture; (b) always start on the last changed
  record with 2 steps (WP-231 D1), "Whole project" only on request, cut by last change; (c) always whole project, cut by last
  change. Recommendation (a): small projects show everything, large ones never show a misleading half. Changes WP-231 D1. **Decided 2026-11-27 (human): (a), with D6 for the start.**
- D6 **Which record the large-project start picks; growing the picture.** The human asked for lazy loading outward from the most
  central entry, kept simple. Growing outward is the steps selector: one more step is one more request for the next ring (one query
  per ring, each depth cached); no incremental layout (dagre lays out the whole picture again, the canvas remounts as today).
  "Most central" is taken as the most connected record (most `ResourceLink` rows, both directions, one aggregate ORM query in
  `NeighbourhoodService`), returned with the "too large" answer as the start; true centrality measures are out (cost per request).
  (a) most connected record; (b) last changed record (WP-231 D1). Recommendation (a): about 20 lines and one query, and the start
  shows the most of the project. **Decided 2026-11-27 (human): (a).**

## Human steps
None.

## Result
Server: `_Rings` → `Rings` + `Neighbourhood` in `core/services/graph_rings.py` (own commit, no behaviour change; it has no raw SQL,
the CTEs stay in `graph.py`). `GraphService.neighbourhood(starts, visible, depth, cap)`: ring 0 is one entry or many of one
project; cap `NEIGHBOURHOOD_CAP` 500. `NeighbourhoodService.of(project, local_id=None, depth)`: depth up to `MAX_DEPTH` 50;
without an id `whole(project)` takes every active entry as ring 0 (at most cap + 1 loaded) and walks to `MAX_DEPTH`; more entries
than the cap, or a walk that hits the cap, answers `too_large: true` (`truncated` true, no lines) with `start` = the most connected
active entry (`most_connected`: one aggregate query, outgoing rows + incoming rows from active entries of readable projects only,
ties by last change) and that entry as the only node. API: `id` optional (`LocalId | None`), `depth` 1–50; `GraphOut.start` is
null for a whole project, new field `too_large`. Whole-project mode is served for any readable project (same rule, same cap);
the screen asks for it only for the documentation project itself.
Screen: `Depth` is a number, `ALL_STEPS` 50; `FocusBar` shows 1 · 2 · 3 · All (also on the class graph, D4) and takes a
`showAllLabel` ("Whole project" on the records graph). `useEntryGraphFocus(home, unnamed)` has modes start / whole / fallback /
focus: it asks the whole project first; `too_large` at the start → the server's start record with 2 steps and the note (D5, D6);
"Whole project" chosen in a too-large project shows only the note. RecordGraph lost its `start` prop (RecordList no longer
computes it: D5 changes WP-231 D1). Without a focus the canvas places nodes in walk order on circles filling from the middle
(`placeGraph(graph, null, …)`), no leaves. Notes (Task 6): cut → "Only the nearest 500 are shown; farther ones are left out. Choose
fewer steps or move the focus"; too large → "… too large to show at once (more than 500). Pick a record …". The class filter
("hide classes") is not in the notes yet: it does not exist before WP-235 (Q185).
Tests: `core/tests_neighbourhood.py` (29: + steps 3 and All, All at the cap, whole project with an unlinked record, leak test,
too large for both cap cases, most connected counts no unreadable links, 404/200, query count); `record-graph.test.tsx` (12),
`graph-view.test.tsx` (+ 3 steps and All), `entry-graph.test.ts` (+ placement without focus). Rewritten: `test_depth_two_expands_own_entries_only`
asserted depth 3 → 422 (replaced behaviour: now depth 51 and 0 → 422); the WP-231 start test (start on the most recently changed
record, replaced by D5/D6: now the too-large start with 2 steps); other record-graph tests expect the whole-project call first.
No seed change, no new dependency.

## Review
2026-11-30, Claude Opus 5.5 (fresh session), diff `reviewed..HEAD` (WP-234 commits aa9c123, e133ab0, 9a59263, dd37ef8).
1. Scope: Tasks 1–6 done; the move commit has no behaviour change; no new dependency, no seed change.
2. Acceptance: steps 3 and All, All at the cap, whole project with an unlinked record, leak test, too large (both cap cases),
   404/200, query count per ring and for the whole project — all in `core/tests_neighbourhood.py`; `make tested` covers HEAD.
3–7. No new entity or field; the endpoint stays behind `ProjectService.get` (404 for unreadable projects, both modes);
   `depth` 1–50 and `id` (`LocalId | None`) validated by the API; no raw SQL added (CTEs stay in `graph.py`); settings untouched.
8. Size limits pass (`check_rules.py` in the batch-end run); rewritten tests named in § Result with a reason that holds
   (replaced behaviour: WP-231 D1 start, depth 3 → 422).
9. New strings de + en follow the glossary (record / Datensatz); no addresses in the notes; no new primary button.
10. STATUS, CHANGELOG, Q185 present.
11. Seams looked at: `GraphService.neighbourhood` (only reader `NeighbourhoodService`), `Rings` (`graph_rings.py`), `MAX_DEPTH`
   (also `ResourceQuery` ancestors, `tests_resource_query.py`: unchanged value), `invalidateGraphs` (matches the whole-project
   key by `_id`), `FocusBar`/`ALL_STEPS` on the class graph (`use-graph-focus.ts`, client-side cut at its own cap). Read-only
   endpoint, no write path. Review focus: whole-project mode expands only the project's own active entries (`Rings.project_id`);
   incoming rows and `most_connected` count only active entries of `visible` projects; the cap holds per ring at every depth, and
   a whole project over the cap returns one node (no unbounded answer).
12–13. Not touched / no new per-kind rule.
Observation, no action: `most_connected` counts `links_out` and `links_in` over two joins (distinct counts, correct); the join
grows with out × in rows per entry, only on projects above the cap. Acceptable at today's sizes.
Verdict: **pass**.
