# WP-114: Edit form in the detail view

Status: ready

Tier: strong   ·   Depends on: WP-111   ·   Size: M (one commit series)

## Goal
In an editable vocabulary or ontology project, editors can create a term, class or property and edit an existing one in the detail
panel. One form, generated from the property registry (ADR-0012, ADR-0016), serves concepts, classes and properties; the parent is
an ordinary field of it (`broader`, `subClassOf`, `subPropertyOf`). Writes carry the resource's `updated_at` (ADR-0024).

## Read first
`docs/adr/0012-concept-property-registry-and-vocabulary-ui.md` § Decision; `docs/adr/0024-writes-carry-their-base-version.md` § Decision;
`docs/design/ui-glossary.md` (tier 2 and 3 rows); `backend/core/schemas/registry.py` (`rdf_field` kinds);
`frontend/src/components/resources/resource-detail.tsx`; `frontend/src/components/resources/resource-fields.tsx`;
`frontend/src/components/profile-editor/lang-inputs.tsx`; `frontend/src/components/records/` (the record editor's `base` + 409 merge, as pattern only).

## Seams
- Tree and table caches (`useResourceTree` ETag, `useResourcePage`) → invalidate after create/save; test: new child appears in the tree.
- A refetch of the open resource while the form is dirty (ADR-0024 A2) → clean form replaced with a notice, dirty form keeps its
  base and the save gets 409 → conflict dialog "reload or keep editing" (reuse `profile-editor/conflict-dialog.tsx`, move it to
  `components/` if needed); test.
- Detail view labels: the same label helper is used by `ResourceFields` (read) and the form, so both show the same words.
- `LangInputs` is used by the form designer → the new `languages` prop defaults to today's de/en; designer tests stay green.
- Read-only cases: frozen project, viewer role, foreign element of a reused project (`isForeign`) → no edit button; test each.

## Tasks
1. `lib/resource-form.ts`: registry `PropertyOut` list → form model (stored, non-derived properties; kind literal/uri/ref/agent;
   `lang`, `multi`); `toData`/`fromData` drop empty values. Unit tests.
2. Inputs per kind in `components/resources/edit/`: language text (project languages, `LangInputs` with a `languages` prop),
   language text lists, web addresses, agents (name + optional ORCID iD), references (D3).
3. Property labels (D1): i18n `resources.properties.<name>` de + en for every registry property; IRI shown in `TechnicalDetails`.
   `ResourceFields` uses them too.
4. `ResourceDetail`: "Edit" switches the panel to the form; save/cancel; unsaved-changes guard; 409 handling as § Seams.
5. "New term" / "New class" / "New property" (`PageHeader` primary action of the tab) and "New child here" in the detail panel
   (parent prefilled); the server mints the code; after create the panel shows the new entry.
6. Hooks in `hooks/use-resources.ts` (`useCreateResource`, `useUpdateResource`) through the generated client; `docs/STATUS.md`.

## Acceptance criteria
- Editor edits the definition of a concept → saved, detail and tree show it; a viewer sees no edit button (tests).
- Changing `broader` to a descendant shows the translated cycle error at the field (server `resource.cycle`).
- Stale save (second tab changed it) → conflict dialog; "reload" shows the current data (test with mocked 409).
- A new class created as child of a selected class appears under it in the class tree.
- No hardcoded property list: adding a field to a Pydantic model shows it in the form without frontend changes (test with a mocked registry entry).

## Tests required
vitest + RTL: form model round trip per kind; edit, create, child create, cycle error, 409 conflict, read-only cases.

## Out of scope
Deprecate and delete (WP-115); table cell editing (WP-032); drag and drop (WP-033); scheme/header (WP-040); references to other
projects' vocabularies through a picker (D3).

## Decisions
Decided (human, 2026-11-13): all as recommended (human: "do as recommended").
- D1 Field labels: plain vocabulary/ontology words per property (e.g. `prefLabel` → "Term" / "Begriff", `altLabel` → "Other
  names" / "Weitere Bezeichnungen") in i18n, the RDF name and IRI only in "Technical details"; the read-only detail view switches
  to the same labels. Decided: yes (today the panel shows `prefLabel`, `altLabel`).
- D2 Languages: the inputs offer the project's languages (`project.languages`), not a fixed de/en. Decided: yes.
- D3 Reference fields: search among this project's entries (existing list search) plus "enter a web address"; links to other
  conserFAIRy vocabularies go in as web addresses for now (a picker across projects and remote sources is later work, backlog). Decided: yes.

## Human steps
None.
