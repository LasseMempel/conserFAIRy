# WP-033: Move entries in the tree

Status: ready

Tier: strong   ·   Depends on: WP-114   ·   Size: M (one commit series)

## Goal
In an editable vocabulary or ontology project, editors move a term or class to another parent in the tree, by drag and drop or by a
"Move to…" dialog (keyboard and touch path). A move is an ordinary resource write of the parent field (`broader`, `subClassOf`) with
the resource's `updated_at` (ADR-0024); no API change.

## Read first
`docs/adr/0024-writes-carry-their-base-version.md` § Decision; `frontend/src/components/resources/resource-tree.tsx`;
`frontend/src/lib/tree.ts`; `frontend/src/hooks/use-resources.ts` (`useResource`, `useUpdateResource`, `staleResource`);
`frontend/src/lib/resource-form.ts` (`toData`/`fromData`); `frontend/src/components/resources/edit/ref-input.tsx` (`search`, as pattern);
`frontend/src/components/resources/resource-detail.tsx` (read-only rules: frozen, viewer, `isForeign`).

## Seams
- Tree cache (`useResourceTree`, ETag on `Project.revision`) and the open detail panel (`useResource`) → both invalidated after a move;
  test: moved node appears under the new parent and the detail panel shows the new parent.
- A second user changed the entry since the tree was read → the move loads the current item first and sends its `updated_at`; a 409
  shows the existing conflict dialog and refetches the tree; test with mocked 409.
- Edit form of the same entry open and dirty (WP-114) → moving that entry is disabled while the form is dirty; test.
- Cycles: dropping onto an own descendant is refused in the browser (tree knows the descendants) and the server `resource.cycle` is shown if
  it still happens; test both.

## Tasks
1. `lib/tree.ts`: `descendantsOf(tree, id)` and `parentsOf`; unit tests.
2. `lib/move.ts` (or a class in `hooks/use-move-resource.ts`): given the current resource, the parent it was moved from and the new parent
   (or none = top level), build the new `data` (single `broader`; `subClassOf`: a drag replaces only the moved-from parent, "Move to…" replaces all parents, D2) and save through
   `useUpdateResource` with `updated_at`.
3. `ResourceTree`: optional `onMove(id, fromParent, toParent)` prop; when set, rows are draggable (native HTML5 drag and drop, D1),
   drop targets are rows and a "top level" zone; invalid targets (self, descendants) are not droppable.
4. "Move to…" in the detail panel menu (`resource-menu.tsx`): dialog with the tree search, "Top level" option, same save path;
   it replaces all parents (D2).
5. After a move: inline notice "Moved X under Y" (`role="status"`, no button, D3); i18n de + en.
6. Wire `onMove` in `ConceptsView` (tree view) and `ClassBrowser` only for editable projects and own entries; `docs/STATUS.md`.

## Acceptance criteria
- Editor drags a concept onto another → saved, tree and detail show the new parent, the notice is announced (tests).
- A class under A and B dragged from A to C is under B and C; then dragged from B to C it is under C only; "Move to…" D puts it
  under D only (tests).
- Viewer, frozen project, foreign element of a reused project: nothing is draggable and "Move to…" is missing (tests).
- Dropping onto a descendant is not offered; a server cycle error is shown translated (tests).
- Keyboard only: "Move to…" works without drag and drop (test).

## Tests required
vitest + RTL: tree helpers; move builder per hierarchy field; drag and drop (fire `dragStart`/`drop`); dialog path; 409; read-only cases.

## Out of scope
Property hierarchy (`subPropertyOf`) moves; sibling order (SKOS has none, the tree sorts by label); moving several entries at once;
undo/redo (WP-049; tree moves are a case of Q44).

## Decisions
Decided (human, 2026-11-13): D1 as recommended; D2 and D3 revised as below.
- D1 Drag and drop with the browser's native drag events, no new dependency; "Move to…" is the accessible path. Decided: yes.
- D2 A class with several parents: a drag moves it away from the parent it was dragged from only, so it can leave all parents step by
  step (dropping on a parent it already has just removes the old one); "Move to…" from the detail panel replaces all parents at once;
  adding a second parent stays in the edit form. Decided: yes.
- D3 No confirmation dialog and no undo button: a plain notice "Moved X under Y" as feedback; undo/redo is WP-049 (Q44). Decided: yes.

## Human steps
None.
