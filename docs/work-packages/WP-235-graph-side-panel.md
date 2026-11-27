# WP-235: Graph side panel: search and list of everything, records graph first

Status: done

Tier: strong   ·   Depends on: WP-234   ·   Size: M (one commit series)

## Goal
Every graph gets a narrow side panel, opened with a button in the graph toolbar: one search box on top, below it everything that
can be selected, grouped ("Sites (3)", "Institutions (2)"); a click selects it in the graph. This package builds the shared panel
and uses it on the documentation graph, with hiding a class and hiding vocabulary terms; WP-236 puts it on the data model graph.

## Read first
- `docs/work-packages/WP-231-documentation-graph.md` § Decisions, § Result
- `docs/work-packages/WP-234-graph-steps-and-whole-project.md` § Tasks, § Decisions
- `frontend/src/components/graph/graph-frame.tsx` (`GraphFrame`), `frontend/src/components/graph/graph-search.tsx` (`SearchBox`)
- `frontend/src/components/records/record-graph.tsx` (`RecordGraph`), `frontend/src/components/records/record-search.tsx`
- `frontend/src/hooks/use-records.ts` (`useRecords`, `useRecordSchemas`), `frontend/src/lib/entry-graph.ts` (`toEntryGraph`)
- `frontend/src/components/ui/sidebar.tsx` (`useSidebar`, `setOpen` writes the `sidebar_state` cookie)
- `frontend/src/lib/view-preference.ts`, `docs/design/ui-glossary.md`

## Seams
- `GraphFrame` is shared with the data model graph (`GraphView`): the panel is an optional slot; without it nothing changes —
  `graph-view.test.tsx` and the class graph tests stay green.
- App sidebar (`useSidebar`): the panel closes it for the time it is open and reopens it afterwards, without writing the
  `sidebar_state` cookie (D2); the header toggle keeps working — test in `graph-panel.test.tsx`.
- Records list API (`GET projects/{slug}/records?type=`): read only, one query per opened group; no API change.
- Filters are local state like the focus (WP-231): never stored, not in the URL.

## Tasks
1. `components/graph/graph-panel.tsx` (no domain code, like the rest of `components/graph/`): props `search`, `groups`
   (`{id, label, count, items?, onOpen, hidden?, onToggleHidden?}`), `selected`, `onPick`; about 15rem wide, groups collapsed, at most
   20 items per group then "show more"; below `md` an overlay. Open state remembered per browser and view kind (`view-preference.ts`).
2. `GraphFrame`: optional `panel`; a toolbar button "List" opens and closes it; while the panel is open the search sits in it
   (the toolbar keeps the button only); the app sidebar behaviour per D2.
3. Documentation graph: groups = classes of the pinned form (`useRecordSchemas`) with counts, opening one lists its records
   (`useRecords(type)`); per group an eye toggle hides its nodes and lines (filter in `lib/entry-graph.ts` before layout); a switch
   "Show vocabulary terms and outside links" (default per D3); the selected record never disappears. i18n de + en.

## Acceptance criteria
- Bad Dürkheim: the panel shows Sites (3) and Institutions (2); each record can be selected from it; search finds any record.
- Opening the panel closes the app sidebar, closing it restores the app sidebar only if it was open; a reload does not leave the
  app sidebar closed.
- Hiding a class removes its nodes and lines; hiding terms removes term and address nodes.

## Tests required
- `components/graph/graph-panel.test.tsx`: groups, show more, pick, open state remembered, app sidebar closed and restored,
  cookie not written.
- `components/records/record-graph.test.tsx`: groups and counts from the form, selecting focuses, hide class, hide terms, no
  technical text.

## Out of scope
Server changes; stored filters; the data model graph (WP-236).

## Decisions
- D1 **Panel closed or open at first.** (a) closed, a "List" button opens it, then remembered per browser; (b) always open.
  Recommendation (a): the graph keeps its space until the person asks for the list. **Decided 2026-11-27 (human): (a), the panel holds the search.**
- D2 **App sidebar.** (a) closes automatically while the panel is open and comes back when it closes (not saved, so a reload or
  another page shows it as before); (b) untouched, the person closes it with the header button; (c) closes and stays closed
  (saved): surprising on every other page. Recommendation (a). **Decided 2026-11-27 (human): (a).**
- D3 **Vocabulary terms in the picture.** Terms (a material, an object type) are nodes like records; a shared term is what links two
  records, so hiding them hides connections. Hidden terms do not move anywhere else (no extra leaves: leaves never show links, WP-231
  D3; the record page lists them). (a) always shown, one switch hides them; (b) hidden at first; (c) hidden at first only with "All"
  and "Whole project" (a rule per mode). Recommendation (a): no second rule, and in the big views the shared terms are the
  interesting part. (Earlier recommendation (c) withdrawn 2026-11-27.) **Decided 2026-11-27 (human): (a).**
- D4 **Remember filters.** (a) not remembered (like the focus); (b) remembered per project in the browser. Recommendation (a). **Decided 2026-11-27 (human): (a).**

## Human steps
None.

## Result
`components/graph/graph-panel.tsx` (`GraphPanel`, no domain code): search slot, groups collapsed with their count, a group's items
loaded on opening (`onOpen`), 20 then "Show N more", the selected item marked, an eye toggle per hideable group, a slot for
switches; `w-64`, below `md` it lies over the canvas. `GraphFrame` got the optional `panel` slot (`{view, render(search)}`): a
"List" button in the toolbar, the search moves into the panel while it is open, the canvas remounts on open/close (fits again);
without the slot nothing changes. `hooks/use-graph-panel.ts`: `usePanelOpen` (view kind `panel` in `view-preference.ts`, keyed by
the graph's view kind, closed first, D1) and `useSidebarHold` (D2: closes an open desktop app sidebar and reopens it when the
panel closes or the graph leaves the page; uses a new `remember` flag of the shadcn `setOpen`, so no `sidebar_state` cookie is
written, and a new `useOptionalSidebar`, so graphs outside the app layout still render). Records graph: `useRecordPanel` groups =
class forms of the pinned form (`classForms`, labels via `classLabel`); `useRecordsByClass` (`use-records.ts`) asks one list per
class: `limit=1` for the count until the group is opened or hidden, then its records (up to 500, the server's page limit);
`filterGraph` (`lib/entry-graph.ts`) takes out the records of hidden classes and, with the switch "Show vocabulary terms and
outside links" off, term and address nodes, with their lines, before layout; the focus never disappears (D3 (a), D4 (a)).
Deviation: the task named `useRecords(type)`; it lists one page with fixed size, so a new `useRecordsByClass` (one query per class
via `useQueries`) does it instead; counts of unopened groups need that one small query per class (the list API has no counts per
class). A class with more than 500 records hides only its first 500 (no such project yet).
Q185 not applied: the filter works in the browser after the server's cap, so "or hide classes" in the too-large and cut notes
would promise more than happens; Q185 is reopened for the human with options.
Tests: `components/graph/graph-panel.test.tsx` (6: groups, counts, show more, pick, eye toggle, closed first and remembered,
search in the panel, app sidebar closed and restored, a closed one stays closed, header toggle works, restored when the graph
leaves, cookie not written), `components/records/record-graph.test.tsx` (+4: groups and counts from the form, search in the panel,
no technical text; pick focuses; hide a class and its lines and show it again; hide terms and web addresses),
`lib/entry-graph.test.ts` (+3: `filterGraph`). Targeted vitest (graph, records, ontology, record-form, lib, hooks, i18n, nav,
layouts, pages: 504 passed), typecheck, lint, format, `check_rules.py`. No test deleted or rewritten, no new dependency, no API
change, no seed change.
