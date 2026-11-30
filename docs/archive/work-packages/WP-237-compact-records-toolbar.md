# WP-237: Records page: toolbar on the tab row, graph fills the window

Status: done

Tier: cheap   ·   Depends on: WP-235   ·   Size: S (one commit series)

## Goal
On a documentation project's Records tab the graph starts right below the tabs and fills the window: the Table/Graph switch and
the page's actions ("Download all", "Other kinds", "New …") move onto the tab row, the graph toolbar (focus trail, steps,
search, "List") lies over the canvas instead of taking its own row, and the canvas grows with the window (human 2026-11-27,
screenshot: about 100 px lost between tabs and canvas).

## Read first
- `frontend/src/layouts/ProjectLayout.tsx`, `frontend/src/components/project/project-nav.tsx`
- `frontend/src/components/records/record-list.tsx`
- `frontend/src/components/graph/graph-frame.tsx`, `graph-canvas.tsx`, `graph-panel.tsx`

## Seams
- Tab bar (`ProjectNav`, every project kind): gains an empty slot on its right; other tabs put nothing there — `records.test.tsx`.
- `GraphFrame` (records graph and class graph): toolbar over the canvas, same controls — `graph-view.test.tsx`,
  `graph-panel.test.tsx`, `record-graph.test.tsx`, `class-graph.test.tsx`.
- `GraphCanvas` height: shared by both graphs.

## Tasks
1. `ProjectLayout` / `ProjectNav`: a slot right of the tabs, on the tab row; `TabActions` renders its children there through a
   portal (inline when there is no slot, e.g. in tests that render the page alone).
2. `RecordList`: switch, "Download all" and the new-record menu go into `TabActions` in both views (D1); the table's filters keep
   their place above the table.
3. `GraphFrame`: focus bar, search and "List" lie over the top of the canvas (D2); the note on left-out nodes stays above it.
4. `GraphCanvas` and the open side panel take the window height minus the page head, at least 24rem (D3).

## Acceptance criteria
- Records tab, graph view: nothing between the tab row and the canvas (unless nodes were left out); the canvas ends near the bottom
  of the window.
- Switching Table ↔ Graph leaves the switch and the actions where they are.

## Tests required
- `records.test.tsx`: switch and actions are on the tab row when the page renders in the project layout.
- Existing graph tests stay green (toolbar controls unchanged).

## Out of scope
The data model's classes page (filters and "Builds on" above the graph; its own package if wanted); the project header.

## Decisions
- D1 **Both views or graph only.** (a) both: the switch and the actions never jump when switching; (b) graph only, as first
  asked: the switch moves on click. Recommendation (a). **Decided 2026-11-27 (human, agreed with the recommendation): (a).**
- D2 **Graph toolbar over the canvas** (top: trail and steps left, search and "List" right). **Decided 2026-11-27 (human).**
- D3 **Canvas fills the window** (both graphs; the footer only after scrolling). **Decided 2026-11-27 (human).**

## Human steps
None.

## Result
`ProjectNav` has a slot right of the tabs (`actionsRef`), handed to the tab pages as `tabActions` in the outlet context;
`components/project/tab-actions.tsx` (`TabActions`) portals into it (inline without the layout). `RecordList` puts the switch,
"Download all" and the new-record menu there in both views (D1). `GraphFrame` lays focus bar, search and "List" over the canvas
top (D2) and gives canvas and panel `h-[max(24rem,calc(100dvh-14rem))]` (D3; `GraphCanvas` is `h-full`, the panel lost its
max height). Tests: `records.test.tsx` +1 (real `ProjectLayout`: actions on the tab row in table and graph view, filters not).
Targeted vitest (records, graph, ontology, project, layouts, pages: 248), typecheck, lint, format, `check_rules.py` pass.
No test deleted or rewritten, no dependency, no API or seed change.
