# WP-193: Ontology graph look (overlaps, kinds of classes, legend)

Status: ready   <!-- ready set by the human 2026-11-24 ("Yes, set ready") -->

Tier: cheap   ·   Depends on: WP-178   ·   Size: S (one commit series; split from roadmap row 129, Q124)

## Goal
Nodes and edges of the ontology graph no longer overlap in the layered layout, and the basic kinds of classes and relations are told
apart: term classes, own classes and classes of built-on data models each by a colour token plus an icon or border (never colour
alone), "is a kind of" and relations by edge shape; the legend explains all of them (Q124).

## Read first
`docs/open-questions.md` § Q124; `frontend/src/lib/graph-layout.ts` (`layoutGraph`, `nodeHeight`); `frontend/src/components/ontology/class-node.tsx`;
`frontend/src/components/ontology/class-graph-flow.ts`; `frontend/src/components/ontology/graph-legend.tsx`; `frontend/src/themes/` (tokens);
`frontend/src/test/` contrast test.

## Seams
- `nodeHeight` and `class-node.tsx` change together (STATUS rule); the layout uses real node sizes.
- New colour tokens go into every theme file and the contrast test per theme × mode.
- Term classes are recognised inside the project only (STATUS rule, `isTermClass` path of WP-124).
- The graph component of WP-178 stays generic: kinds are node data of the ontology graph, not of `graph-view.tsx`.

## Tasks
1. Layout: dagre with real node sizes, rank and node separation from them, edge label space (`edgesep`, `ranksep`); a test that no
   two boxes of a KuR-sized graph overlap.
2. Node kinds: `GraphNode.kind` (`own` | `term` | `builtOn` | `foreign`) in `OntologyGraphBuilder`; `class-node.tsx` renders token +
   icon/border per kind; edge shapes: kind-of solid with a hollow triangle, relations dashed (today) with their label.
3. Legend lists every kind shown; tokens in `src/themes/*.css`; contrast test extended.
4. `docs/STATUS.md` (Ontology editor line), `CHANGELOG.md`.

## Acceptance criteria
- The KuR graph ("show all", built-on classes off) has no overlapping node boxes.
- A term class, an own class and a CRM class look different without colour (icon or border) and the legend names each.

## Tests required
vitest: layout without overlaps (box intersection over the KuR-sized fixture); node kind per class; legend entries; contrast test
for the new tokens in every theme and mode.

## Out of scope
A force layout (D1). Selection and focus (WP-178). List/tree panels (WP-129).

## Decisions
- D1 **Q124: layout.** **Recommendation: keep the layered layout** ("is a kind of" reads top-down) and fix overlaps with real node
  sizes and spacing before considering a force layout (Q124 recommendation). **Decided (human 2026-11-24): as recommended.** No stored node positions (human: "No").
- D2 **Kinds by colour + icon or border.** **Recommendation:** own classes: card colour (today); term classes: a tag icon; classes of
  built-on data models: muted with a book icon; outside the chain: dashed (today). All in the legend. **Decided (human 2026-11-24): as recommended.**
- D4 **Which foreign classes are drawn** (human 2026-11-24, ADR-0032; any data model, not CRM only): a foreign class the model
  uses (taken in, or the end of a relation) is drawn as part of the model with the read-only look; a foreign class that is only a
  parent ("is a kind of" target) is hidden by default and shown by the existing switch. **Decided.** How relations and their
  inheritance are drawn stays out (human: "not now").
- D3 **Place in the order.** **Recommendation: in the "Graph overhaul" batch right after 191** (it needs only 178), since the demo
  shows the graph; if time is short, after the meeting. **Decided: in the batch after 191.**

## Human steps

## Result
