# WP-191: Graph toolbar and context menu

Status: done   <!-- ready set by the human 2026-11-24 ("Yes, set ready") -->

Tier: strong   ·   Depends on: WP-178   ·   Size: M (one commit series; split from roadmap row 178)

## Goal
The selected node in the graph has a small toolbar next to it with its actions; the same actions are in a context menu opened by
right-click, long press or a "⋯" on the node; an edge has the same for its actions (open the relation, remove). Node and edge actions
leave the detail panel in the graph view, which keeps the details and "Edit" (human 2026-11-18: toolbar, no wheel, no double-click).
A click keeps opening the details.

## Read first
`frontend/src/components/ontology/class-graph.tsx`; `frontend/src/components/ontology/graph-dialogs.tsx` (`ConnectDialog`,
`EdgeDialog`); `frontend/src/components/resources/resource-detail.tsx` (buttons "New child here", "Add property", `ResourceMenu`);
`frontend/src/components/resources/resource-menu.tsx`; `frontend/src/hooks/use-graph-edit.ts`; `docs/work-packages/WP-178-graph-focus-and-search.md`
§ Tasks 2.

## Seams
- One action list per entry (`hooks/use-entry-actions.ts`, D1) is read by the toolbar, the context menu and, in the list view, the
  detail panel: the dialogs (move, deprecate, delete, new property, new child) stay the existing ones; `resource-menu.test.tsx`,
  `resource-detail.test.tsx`.
- Permissions: the list shows only what the user may do (editor vs viewer, own vs taken copy, foreign node: no actions); the API
  checks again. Tests per role.
- `EdgeDialog` (WP-118: remove, ask which end) becomes the edge's menu entries; `graph-dialogs.test.tsx` follows.
- Dirty edit form (`blocked`, WP-118): connection-starting actions are disabled while the class's form has unsaved changes.
- Touch: long press must not start a drag; React Flow's `NodeToolbar` for placement.

## Tasks
1. `hooks/use-entry-actions.ts`: entry → `{id, label, run, destructive?}[]` for classes (open, "+ value", new relation from here,
   "is a kind of"…, mark no longer in use, delete; D2), edges (open relation, remove).
2. `components/graph/node-toolbar.tsx`, `components/graph/context-menu.tsx` (shadcn `context-menu`:
   `npx shadcn@latest add context-menu`; it comes from the `radix-ui` package already installed, so no new dependency), wired through `graph-view.tsx` (generic: actions come from the caller).
3. `ClassGraph`: passes the actions; `EdgeDialog` replaced by the edge toolbar/menu (the "which end" question stays a dialog).
4. `ResourceDetail`: in the graph view only details + "Edit"; in list and tree views it renders the same action list (D3).
5. i18n de + en; `docs/STATUS.md` (Ontology editor line), `CHANGELOG.md`.

## Acceptance criteria
- Selecting a class shows the toolbar next to it; right-click, long press and "⋯" open a menu with the same entries.
- A viewer sees only "open"; a foreign node has no toolbar.
- In the graph view the detail panel has no action buttons besides "Edit"; in the list view nothing is lost.

## Tests required
vitest: toolbar and context menu list the same actions per role (editor, viewer) and kind (own, taken copy, foreign); keyboard
access to the menu ("⋯" button, Escape closes); edge menu removes an edge and asks for the end where WP-132 D3 says so; detail
panel without actions in the graph view.

## Out of scope
Vocabulary and record graphs (WP-192, WP-042). Reordering the ontology actions for the list views (WP-129 D4).

## Decisions
- D1 **One action list for toolbar, context menu and detail panel.** **Recommendation: yes** (`useEntryActions`), so list and graph
  cannot drift and WP-192/042 pass their own lists. **Decided (human 2026-11-24): as recommended.**
- D2 **Which actions on the toolbar, which only in the menu?** **Recommendation:** toolbar: open, "+ value", "new relation from
  here" (opens the relation form with this class as "applies to"); menu: all of them incl. "is a kind of …", "no longer in use",
  delete. One primary action at most (ADR-0023).
  **Decided (human 2026-11-24): no toolbar.** A "⋯" button on the selected node, right-click and long press open one menu with all
  actions (focus here, + value, new relation, is a kind of …, no longer in use, delete); `node-toolbar.tsx` is not built. A toolbar may
  come back once a few actions are clearly used all the time.
- D3 **List and tree views:** keep the actions in the detail panel there. **Recommendation: yes**; only the graph view moves them. **Decided (human 2026-11-24): as recommended.** (The ontology views are table only, WP-129.)

## Human steps

## Result
Done 2026-11-24. `hooks/use-entry-actions.ts` is the one list (D1): new child here, add property (classes), move to…, no longer in
use…, delete… for own entries; only "Remove from this data model…" for a taken copy; nothing for viewers and foreign entries.
`components/graph/context-menu.tsx` (generic) renders a list as `ActionMenu` ("⋯") and `PointMenu` (one menu at the pointer).
`GraphCanvas` opens a node's menu on right-click (`onNodeContextMenu`) and on a long press (`hooks/use-long-press.ts`: finger or pen
resting 600 ms, a move over 8 px cancels, so it never starts a drag); edges on click. One menu for the whole graph, none per node
(follow-up, human 2026-11-25: a Radix context menu per node made the 150-class graph slower). `ResourceMenu` became `resources/entry-dialogs.tsx` (the dialogs only).
Graph (D2, no toolbar): "⋯" on the selected class, right-click and long press on any own or taken class open "Show details",
"Focus here" (`GraphView` hands `focus` to its canvas) and the entry actions; those that link to the class (new child, add property,
move) are disabled while its form has unsaved changes. A click or right-click on an edge opens "Open relation" / "Remove…";
`EdgeDialog` is now `RemoveEdgeDialog` (confirmation, "which end" where WP-132 D3 says so). Detail panel: graph view only "Edit";
list view "Edit", the adding actions as buttons and the rest behind "⋯", as before.
Deviations, for the human: (1) in the graph view the detail panel is **not modal** (closes by its button or Escape, not by a click
in the graph), otherwise the "⋯" of the selected class could not be reached; (2) "is a kind of…" is the existing "Move to…" dialog
under that name (it puts the class under the chosen parent only); (3) "new relation from here" is the same action as "Add property"
(both open the property form with this class as "applies to"), so the menu has one entry; (4) viewers also get "Focus here".
`npx shadcn add context-menu` also added the unrelated npm package `cn`; reverted, no new dependency.
