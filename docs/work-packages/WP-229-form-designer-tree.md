# WP-229: Form designer as a tree of pages

Status: ready   <!-- set on the human's instruction 2026-11-30 -->

Tier: strong   ·   Depends on: WP-227   ·   Size: M (one commit series)

## Goal
The form designer shows the form as a tree over its pages (ADR-0028 § 14) instead of page tabs: a root page, a line down to the
target page of each relation to records, one class in several places marked "also used under …", a page already above on the same
path folded as a link; parts stay inside their page. Selecting a page opens its panel (settings and field list, as today's tab);
"+ Field" sits on the selected page. Line settings and the "+" handle follow in WP-230.

## Read first
- `docs/adr/0028-records-are-things-forms-are-views.md` § 14; Q135 (`docs/archive/decided-questions.md`, spike feedback)
- `frontend/src/components/profile-editor/profile-designer.tsx`, `class-form-tabs.tsx`, `class-form-settings.tsx`, `field-card.tsx`
- `frontend/src/hooks/use-designer-copy.ts`, `frontend/src/lib/forms-draft.ts`
- `frontend/src/components/graph/graph-canvas.tsx`, `frontend/src/lib/graph-layout.ts` (dagre, top-down)

## Seams
- `components/graph/` stays domain-free: the tree is built in `lib/form-tree.ts` and drawn with the shared canvas —
  `graph-view.test.tsx`, `graph-layout.test.ts`.
- Designer draft and save (`FormsDraft`, one `PUT` with `revision`): unchanged; the tree only reads the draft —
  `class-forms-designer.test.tsx`, `profile-designer.test.tsx`.
- Fields of a page belong to its class: editing a page under one line changes it everywhere (one node per class, D2).

## Tasks
1. `lib/form-tree.ts`: from the draft's pages and their "relation to records" fields (WP-227 rule) a tree from the root (D1): one
   line per relation (label, direction), a class met again on the same path folded as a link, a class under several parents marked
   "also used under …".
2. `FormTree` on the shared canvas (top-down layout); selecting a page centres it and opens its panel beside the canvas (today's
   tab content: settings, fields, "+ Field" on the page's toolbar, a warning on a part without fields from WP-170).
3. Root choice per D1; page tabs (`class-form-tabs.tsx`) go; "Add page" stays until WP-230's "+" handle.
4. i18n de + en, glossary rows for "also used under", "shown above".

## Acceptance criteria
- KuR form: the tree starts at Dokumentation, every page reachable; a page under two parents is one node with "also used under …".
- Selecting a page and adding a field saves as before (same `PUT`).
- A page no relation reaches still appears (under the root as "not linked", D1).

## Tests required
- `form-tree.test.ts`: lines from both directions, fold on repeat, shared page, unlinked pages.
- `form-tree.test.tsx` / designer tests: select → panel, "+ Field", no tabs; no-technical-text test (tier-1 screen).

## Out of scope
Clicking lines and their settings, the "+" handle (WP-230); record form preview (Q135: none for now).

## Decisions
- D1 **Which page is the root.** With the start page gone (WP-172): (a) the page no other page links to (the bundling class); with several such pages a choice above the canvas, first in page order preselected; pages no relation reaches hang
  under a "Not linked" group; (b) always a choice, nothing preselected. Recommendation (a): the KuR form opens without a click. **Decided 2026-11-30 (human): (a); see the note below on what "links to" means with field pairs.**
- D2 **A page in several places**: (a) one node with lines from every parent (a graph, not a strict tree) plus the "also used under"
  mark; (b) a copy of the node under each parent, edits shown in all copies. Recommendation (b) matches ADR § 14 ("one class may appear
  in several places … marked 'also used under …'") and keeps the picture a tree; (a) is fewer nodes but crossing lines. **Decided 2026-11-30 (human): (b).**

Note on D1 (Prepare, 2026-11-30; **confirmed by the human 2026-11-30**): a relation to records is usually a field pair (the forward field on one page, the
read-back field on the other, WP-227), and the profile does not record which end was added first, so "the page no other page links
to" does not exist: every page of a pair is linked from the other. Proposed reading of (a): the root is the page with the most
lines (a pair counts once; ties: page order), preselected, with the choice above the canvas; the tree is walked from the root,
nearest first. In KuR that is **Objekt**, the hub (WP-182; Dokumentation is a linked list under it), not Dokumentation as the batch
list said.

## Human steps
None.

## Result
