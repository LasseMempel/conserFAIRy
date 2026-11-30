# WP-230: Relation lines with their own settings

Status: ready   <!-- set on the human's instruction 2026-11-30 -->

Tier: strong   ·   Depends on: WP-229   ·   Size: M (one commit series)

## Goal
In the designer tree a click on a relation line opens its settings: how many, importance, direction and reverse name, label, help,
chapter, remove; a "+" handle on a page adds a relation (property and target class), the only way a new class enters the form
(Q135 feedback, ADR-0028 § 14).

## Read first
- `docs/adr/0028-records-are-things-forms-are-views.md` § 14; `docs/adr/0010-profile-shacl-validation.md` (obligation levels)
- `docs/work-packages/WP-229-form-designer-tree.md` § Tasks; `docs/work-packages/WP-227-relations-without-modes.md` § The rule
- `frontend/src/components/profile-editor/field-settings.tsx`, `relation-step.tsx`, `add-field-dialog.tsx`, `add-class-form-dialog.tsx`
- `frontend/src/lib/forms-draft.ts` (`withBackReference`), `frontend/src/lib/form-tree.ts`

## Seams
- A line is a field of the page it starts from; its settings are that field's settings, read and written through `FormsDraft`
  (one `PUT`) — `class-forms-designer.test.tsx`.
- Direction flips where the link is stored (WP-227): turning a line round moves the field to the other page and keeps or adds the
  forward field there — `forms-draft` tests.
- Reverse name writes the data model (`PropertyRules` pairing, Q113) only where the property is own; reused properties show it read-only.

## Tasks
1. Clickable lines on the tree canvas (`components/graph` gets an edge click callback, no domain code); the side panel shows the
   line's settings (D1 words), numbers only in technical details.
2. Direction and reverse name: per WP-227, moving the field between the two pages through `FormsDraft`.
3. "+" handle on a selected page: property (candidates of that class, as in "Add field") and target class; a new class gets a page.
   "Add page" (`add-class-form-dialog.tsx`) goes.
4. Remove a line: removes the field (and an added forward field that nothing else uses, with the remove dialog's warning).
5. i18n de + en.

## Acceptance criteria
- Clicking the line Objekt → Eingriff opens its settings; changing "how many" to "several" and saving shows it after reload.
- Turning a line round moves the link to the other page; record form and SHACL export show the new side.
- A new class enters only through "+" on a page.

## Tests required
- Designer tests: open line settings, each setting saved, direction flip, "+" with a new class, remove with warning; no-technical-text.

## Out of scope
"Belongs to one / several" on the far end (WP-181); moving records (WP-181).

## Decisions
- D1 **"How many" in words.** Q135 asked for "one, several, at least one". The form already has importance (required,
  recommended, …), so "at least one" would say the same as "required". (a) how many: *one* / *several*; importance stays its own
  choice; (b) three choices *one* / *several* / *at least one* that also set importance. Recommendation (a): one meaning per control. **Decided 2026-11-30 (human): (a).**

## Human steps
None.

## Result
