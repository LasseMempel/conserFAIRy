# WP-115: Deprecate and delete in the detail view

Status: ready

Tier: cheap   ·   Depends on: WP-114   ·   Size: S (one commit series)

## Goal
Editors can mark a term, class or property as no longer in use, optionally naming a replacement, and delete one that was never
published. The existing endpoints (`…/resources/item/deprecate`, `DELETE …/resources/item`) get their UI.

## Read first
`docs/adr/0004-releases-and-deprecation.md` § Decision; `backend/core/services/resources.py` (`deprecate`, `delete`: the refusal codes
`resource.released`, `resource.referenced`, `resource.reused_not_deprecated`); `frontend/src/components/resources/resource-detail.tsx`;
the reference input of WP-114 (`components/resources/edit/`); `frontend/src/components/project/delete-project-dialog.tsx` (dialog pattern).

## Seams
- Deprecate sends the detail's `updated_at` (WP-111) → 409 shows the WP-114 conflict dialog; test.
- Tree/table caches invalidated after both actions; a deleted entry's panel closes; test.
- Referrers of the same project block a delete (`resource.referenced` lists them) → the dialog lists their labels, links open them.

## Tasks
1. Detail panel menu: "No longer in use…" (dialog with optional replacement: the WP-114 reference input) and "Delete…" (only
   while the entry is not in a release: `ProjectDetailOut` release info or the 409 `resource.released`, D1).
2. Refusals shown translated through `ProblemAlert` (codes exist since WP-078); referrers listed by label.
3. i18n de + en; `docs/STATUS.md`.

## Acceptance criteria
- Deprecate with a replacement → badge "no longer in use" and "Replaced by" link in the detail (test).
- Delete of an unpublished, unreferenced entry → gone from tree and table (test); of a published one → no delete action, or the
  translated refusal (D1).
- Viewer: neither action (test).

## Tests required
vitest + RTL for both dialogs, the refusals and the role check.

## Out of scope
Undo deprecation; bulk actions; deleting reused foreign elements differently from today's service rule.

## Decisions
Decided (human, 2026-11-13): all as recommended (human: "do as recommended").
- D1 Delete offered only when the entry is not in a release: the client hides the action when the resource's `local_id` appears
  in the latest release, if `ResourceOut` can tell (else show it and rely on the 409). Decided: show the action, rely on the
  server refusal with a clear message (no new response field).

## Human steps
None.
