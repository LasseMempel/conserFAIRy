# WP-236: Data model graph: the side panel with every class

Status: done

Tier: cheap   ·   Depends on: WP-235   ·   Size: S (one commit series)

## Goal
The classes graph of a data model gets the side panel of WP-235: its search on top, every class listed below, grouped by where it
comes from (this model, then each model it builds on); a click selects the class in the graph.

## Read first
- `docs/work-packages/WP-235-graph-side-panel.md` § Tasks, § Decisions
- `frontend/src/components/graph/graph-view.tsx` (`GraphView`), `frontend/src/components/graph/graph-panel.tsx` (`GraphPanel`)
- `frontend/src/components/ontology/class-graph.tsx`, `frontend/src/lib/ontology-graph-filter.ts`
- `frontend/src/hooks/use-graph-focus.ts` (`useGraphFocus`)

## Seams
- Existing filters and legend of the class graph (`ontology-graph-filter.ts`, `graph-legend.tsx`): the panel only lists and
  selects; hiding stays with the existing filters (D1) — class graph tests.
- Selection `?item=` (STATUS § Frontend): a pick sets it like a click on the canvas — `class-graph` tests.

## Tasks
1. `GraphView` passes a `panel` to `GraphFrame`: groups from the graph's nodes (own classes; per built-on model its classes),
   counts, the existing local search moved into the panel per WP-235 Task 2.
2. A pick focuses the class and selects it (`?item=`). i18n de + en.

## Acceptance criteria
- On a model built on CIDOC CRM the panel lists own classes and "CIDOC CRM (n)"; picking a class focuses and selects it.

## Tests required
- `components/graph/graph-view.test.tsx`: panel groups, pick focuses and selects; no technical text on the classes page.

## Out of scope
Properties page; new filters (the existing ones stay where they are).

## Decisions
- D1 **Hiding in the data model panel.** (a) none, the existing filters above the graph stay the only way: no second place for the
  same thing; (b) eye toggles per group as in the documentation graph, replacing the existing filters (a bigger change).
  Recommendation (a). **Decided 2026-11-27 (human): (a).**

## Human steps
None.

## Result
`GraphView` got an optional `panel` (`{view, groups}`, rendered as `GraphPanel` through the `GraphFrame` slot; a pick = the search's jump:
focus + select). `hooks/use-class-panel.ts` (`useClassPanel`): own and term classes in "This data model", built-on classes grouped by
`builtOn.sourceOf` (the only built-on model when unknown), classes outside the project left out, empty groups dropped. No hiding (D1 a).
Tests: `graph-view.test.tsx` (+1), `class-graph.test.tsx` (+2: groups with counts, pick selects `?item=`; no technical text).
Targeted vitest (graph, ontology, records, i18n), typecheck, lint, format, `check_rules.py` pass. No test deleted, no dependency, no API or seed change.
