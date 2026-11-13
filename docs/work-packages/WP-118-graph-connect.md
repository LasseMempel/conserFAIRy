# WP-118: Connect classes in the ontology graph

Status: draft

Tier: strong   ·   Depends on: WP-054   ·   Size: M (one commit series)

## Goal
In the graph view of an editable ontology, editors drag from one class to another to say "is a kind of" or to create a relation
between them, and remove an edge they own. Every change is an ordinary resource write with `updated_at` (ADR-0024); no API change.
Split from WP-054 (2026-11-13).

## Read first
`docs/work-packages/WP-054-ontology-graph-view.md` § Tasks; `frontend/src/components/ontology/class-graph.tsx`;
`frontend/src/lib/ontology-graph.ts`; `frontend/src/hooks/use-resources.ts` (`useCreateResource`, `useUpdateResource`, `staleResource`);
`frontend/src/components/resources/edit/registry-form.tsx`; `docs/adr/0014-ontology-sources-and-base-releases.md` § Decision (extend, never edit).

## Seams
- Class tree and property caches → invalidated after each write; the graph and the class tree show the new edge; test.
- Detail panel open on the changed class with a dirty form (WP-114) → connecting from that class is disabled while dirty; test.
- 409 (someone changed the class or property) → conflict dialog, graph refetches; test with mocked 409.
- Read-only: frozen project, viewer, foreign (reused) elements as source → no connect handles; a foreign class may be a target; tests.

## Tasks
1. Connect handles on editable own class nodes (React Flow `onConnect`); dropping on a class opens a small menu (D1).
2. "Is a kind of": adds the target to the source's `subClassOf` (cycle refused in the browser via the class tree, server `resource.cycle`
   shown otherwise).
3. "New relation": opens the WP-114 create form for an object property with domain = source and range = target prefilled; after save
   the edge appears.
4. Edge actions on own edges: "Remove" (`subClassOf` entry or the property's domain/range, after a confirm), "Open relation" (detail panel).
5. i18n de + en; `docs/STATUS.md`.

## Acceptance criteria
- Dragging own class A onto class B and choosing "is a kind of" makes A a subclass of B (graph and tree; tests).
- "New relation" saves an object property with domain A and range B (test).
- Removing an own edge updates the class or property; foreign and frozen edges offer no removal (tests).
- A cycle is refused with the translated message (test).

## Tests required
vitest + RTL: connect menu actions, prefilled create form, edge removal, 409, read-only cases.

## Out of scope
Moving an existing relation's ends by dragging edge ends; datatype properties; layout persistence.

## Decisions
Decided (human, 2026-11-13): all as recommended.
- D1 Gesture: drag from class A to class B → menu "A is a kind of B" | "New relation from A to B" | cancel; only own (not reused,
  not frozen) classes can be the source. Decided: yes.
- D2 Removing an edge asks for confirmation while there is no undo; undo/redo (WP-049, Q44) replaces it later. Decided: yes.

## Human steps
None.
