# WP-119: Build on another ontology in the app (UI)

Status: ready

Tier: strong   ·   Depends on: WP-053   ·   Size: M (one commit series)

## Goal
When creating an ontology, a user can choose "Build on an existing ontology" and pick a release; on the Classes and Properties tabs,
editors add elements from the imported releases ("Take from CRM…") and remove unused ones; own subclasses and properties are created
with the WP-114 form, whose parent picker already offers the taken elements. Split from WP-053 (2026-11-13).

## Read first
`docs/work-packages/WP-053-build-on-ontology-api.md` § Tasks, § Decisions; `frontend/src/components/projects/create-project-dialog.tsx`;
`frontend/src/components/projects/form-base-field.tsx` (release picker, as pattern); `frontend/src/components/ontology/class-browser.tsx`;
`frontend/src/components/ontology/property-table.tsx`; `frontend/src/components/resources/resource-menu.tsx`;
`docs/design/ui-glossary.md` (tier 2 rows); `docs/adr/0023-plain-language-first.md` § Decision.

## Seams
- Class tree, property list and project detail (`imports`) caches → invalidated after add/remove; test.
- `form-base-field.tsx` is used by "Start a new form" (WP-112) → if it is generalised, its tests stay green.
- Reused elements in the detail panel: no edit/deprecate/delete (WP-114/115 `isForeign`), but "Remove from this ontology" when unused;
  the 409 "still used" names the own elements; test.

## Tasks
1. Create dialog (ontology kind): "Start empty" | "Build on an existing ontology" + release picker (readable released ontologies).
2. Overview / Classes tab: "Builds on CRM 7.1.3" list with "Add another ontology" (editor+).
3. Find before create (D2): "New class" / "New property" first searches the built-on releases; picking a hit takes it in, "Create my
   own" follows only after that. The parent, domain and range fields of the WP-114 form search the built-on releases too; picking an
   element not taken yet takes it in (WP-053 endpoint) before the save.
4. "Take from …" dialog on the Classes and Properties tabs: search in the imported release's classes or properties
   (classes from `…/releases/{version}/classes`, properties from the release snapshot `GET …/releases/{version}`; no new endpoint), multi-select, add.
5. "Remove from this ontology" in the menu of a reused element; plain error when still used.
6. i18n de + en, glossary rows if new words; `docs/STATUS.md`.

## Acceptance criteria
- Create "My conservation ontology" building on CRM; take `E22 Human-Made Object`; create an own subclass of it with the edit form;
  tree shows it under E22 (test with mocked API).
- Viewer sees no take/remove actions (test).
- Removing a used element shows which own elements use it (test).
- "New class" with a query matching a built-on class offers it before "Create my own"; choosing a not-yet-taken CRM class as parent
  takes it in and saves the own class under it (tests).

## Tests required
vitest + RTL: create dialog path, take dialog (search, multi-select), remove, read-only cases.

## Out of scope
API (WP-053); moving to a newer base release (WP-110); a remote ontology source (WP-067); searching ontologies the project does not
build on yet (FrankenOnt, backlog).

## Decisions
Decided (human, 2026-11-13): all as recommended.
- D1 Words: "Builds on" / "Baut auf" for imports, "Take from …" / "Aus … übernehmen" for adding reused elements (glossary rows added).
  Decided: yes.
- D2 Find before create: new classes and properties and the parent/domain/range fields search the built-on releases first, so nobody
  creates an own "Object" next to E22 (human, 2026-11-13). Decided: yes.

## Human steps
None.
