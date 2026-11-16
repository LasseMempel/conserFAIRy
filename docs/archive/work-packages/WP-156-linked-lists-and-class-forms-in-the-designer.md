# WP-156: Linked lists on the record page, class forms in the designer

Status: done

Tier: strong   ·   Depends on: WP-135, WP-155, WP-157   ·   Size: M (one commit series)

## Goal
A record page shows its linked lists under the parent ("+ add" opens the child class form with the link preset); the form designer
lists the class forms, adds one for a class of the data model, and sets a relation's mode (*part of*, *linked list*, *pick existing*).

## Read first
`docs/adr/0028-records-are-things-forms-are-views.md` § 3, 4; `docs/design/ui-glossary.md`;
`frontend/src/components/profile-editor/profile-designer.tsx`, `field-settings.tsx`, `add-field-dialog.tsx`;
`frontend/src/components/records/record-editor.tsx`; `frontend/src/hooks/use-profile.ts`.

## Seams
- Designer save sends all class forms with the base revision (ADR-0024); a refetch while editing keeps the open class form;
  `profile-designer.test.tsx`.
- Setting *linked list* adds the back reference field to the child class form (D3) in the same save; backend refusal codes shown
  translated (ADR-0027); `profile-designer.test.tsx`.
- Record page cache: creating a child invalidates the parent record query (its `linked` and issues); `records.test.tsx`.

## Tasks
1. Designer: class form list (default first), "add a class form" (class picker from the data model release), switch between them.
2. Field settings of a relation: mode select in plain words; *linked list*/*pick existing* need a class form of the target class
   (offer to add it); *linked list* writes the back reference on the child.
3. Record page: per `list` field a section with the linked records (name, link to their page) and "+ add"
   (`records/new/<word>?link=<field>&to=<address>` presets the back reference).
4. i18n de + en, glossary entries for the three modes; `docs/STATUS.md`, `CHANGELOG.md`.

## Acceptance criteria
- In the designer, adding `Intervention` and setting the object's interventions to *linked list* saves both class forms.
- On the object page "+ add" opens the intervention form with the object preset; after saving, the object page lists it.
- Tier-1 tests: designer mode words and the record page show no IRIs or CRM codes.

## Tests required
vitest: class form list and add, mode change writes the back reference, linked list section and "+ add" preset, no-technical-text.

## Out of scope
Starting from ontology property suggestions, word and identifier field choice (WP-136); bulk table (WP-138); Playwright e2e of the
slice (with WP-142, D10).

## Decisions
Batch Things slice, approved by the human 2026-11-15 ("Set ready"; D1: the split into 134, 148, 155, 135, 156).
- D3 (human 2026-11-15, as recommended): setting *linked list* writes the back reference on the child class form in the same save.
- D10 (as recommended): no demo seed and no Playwright e2e in this batch; e2e with WP-142.

## Human steps

## Result
Done 2026-11-16. Designer: `ClassFormTabs`, `RelationMode`, `FormsDraft`, `useDesignerCopy`, `useClassNames`; record page:
`LinkedLists`, `linkPreset`. The record page learns its lists from a new `ui:lists` entry of the UI schema (backend
`ProfileSchemaBuilder`, no endpoint change): titles and target classes of linked lists were nowhere on the client.
Choices made: *linked list* only for top-level relations (the back reference is one step); a section with fields inside keeps its
mode; the back reference is labelled with the parent's class name. Tests: `class-forms-designer.test.tsx`,
`linked-lists.test.tsx`, `tests_profile_schema.py` (`ui:lists`).
