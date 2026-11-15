# WP-127: Ontology graph look

Status: done

Tier: strong   ·   Depends on: WP-118   ·   Size: M (one commit series)

## Goal
The class graph becomes a pleasant main view: rounded nodes that fit long labels, a plain background in the theme's colour, readable edge labels, theme
tokens only. The layout stays dagre (no force layout, D2).

## Read first
`frontend/src/components/ontology/class-graph.tsx`; `frontend/src/components/ontology/class-node.tsx`;
`frontend/src/components/ontology/class-graph.css`; `frontend/src/lib/ontology-graph.ts` (`layoutGraph`, `nodeHeight`);
`src/themes/` (token names only, one theme file).

## Seams
- Graph editing (WP-118, `use-graph-edit.ts`, `class-graph-connect.test.tsx`): connect handles, drag and the edge dialog keep working
  with the new node shape; the existing connect tests pass unchanged except for selectors (Q98: wait for
  dialogs to close before querying the graph).
- Theme contrast test (`src/test/` contrast per theme × mode): new tokens, if any, are added to every theme file and to the test.

## Tasks
1. `class-node.tsx`: rounded node (pill/rounded rectangle, D1) with the label wrapped to two lines before truncating; foreign and
   deprecated nodes keep their distinct look via tokens.
2. `class-graph.css`: plain background in one colour from the theme (no dots or grid; the page background token or a
   surface token next to it, D3); edge labels on a background token with padding;
   "is a kind of" and relation edges told apart by line style and arrow, not by colour alone. No hex values.
3. `lib/ontology-graph.ts` (`layoutGraph`, `nodeHeight`): spacing for the new node size (two label lines), so connected classes
   cluster as today without overlapping.
4. i18n de + en; `docs/STATUS.md`; `CHANGELOG.md`.

## Acceptance criteria
- A class named "Konservierungs- und Restaurierungsmaßnahme" shows on two lines, no overflow outside the node (test on the node).
- `class-graph-connect.test.tsx` and `class-graph.test.tsx` pass; contrast test passes for every theme × mode.

## Tests required
vitest + RTL: node wrapping; `ontology-graph.test.ts`: node heights and no overlapping boxes for long labels.

## Out of scope
Showing datatype properties, "+ value", deprecated switch (WP-128); side-by-side views (WP-129); storing node positions on the server.

## Decisions
- D1: node shape. Decided (human, 2026-11-15, as recommended): rounded rectangles (pills), not circles: circles waste space and cut labels like
  "Konservierungsmaßnahme"; the listed values under the label (WP-118) need a rectangle anyway.
- D2 (Q106), decided (human, 2026-11-14): no force layout; dagre already clusters connected classes. The package is about the look.
- D3, decided (human, 2026-11-15): the drawing board background is one plain colour that fits the theme (no dot pattern); it
  comes from an existing token, or a new token in every theme file covered by the contrast test.

## Human steps
None.

## Result
Done 2026-11-15. Nodes: rounded rectangles, label `line-clamp-2` with `break-words hyphens-auto`; `nodeHeight` counts the label
lines via `labelLines` (word-wrap estimate, 18 characters per line, at most 2), node width 220, dagre `nodesep` 48 / `ranksep` 96.
Board: `--background`, `<Background />` removed. Edges: kindOf solid + closed arrow, relation dashed + open arrow; labels on
`--card` with `--border` stroke. No new tokens, so the contrast test is unchanged. No new i18n keys. Not checked in a real browser:
the line estimate may leave a little empty space under short two-word labels.
