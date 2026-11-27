# WP-234: Documentation graph: any number of steps and the whole project

Status: draft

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
3. `NeighbourhoodService.of`: `depth` up to `MAX_DEPTH` (50); `id` optional → whole project (D2). Cap per D3.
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
  "All"; (c) a slider. Recommendation (a): one click, and beyond 3 steps "All" is nearly always the same picture.
- D2 **Whole project.** (a) an own button "Whole project" next to the steps: no record in the middle, every record and its links;
  (b) only "All" around the selected record: records not connected to it (another site) never appear together. Recommendation (a).
- D3 **Node cap.** Today 150 nodes. (a) 500 for every mode: dagre still lays it out in well under a second, the picture gets dense;
  (b) keep 150, rely on filters; (c) no cap: one huge project can freeze the browser. Recommendation (a).
- D4 **Data model graph.** The selector is shared: (a) the class graph gets 1 · 2 · 3 · All too (it already has "show all");
  (b) keep 1 · 2 there (a second selector variant). Recommendation (a).
- D5 **How the graph starts.** (a) whole project when it fits under the cap, else the last changed record with 2 steps; (b) always
  the last changed record (today, WP-231 D1) with 2 steps; (c) always the whole project. Recommendation (a): small projects show
  everything at once, large ones stay readable. This changes WP-231 D1.

## Human steps
None.

## Result

## Review
