# WP-162: Same as (UI)

Status: draft

Tier: strong   ·   Depends on: WP-140, WP-160   ·   Size: M (one commit series)

## Goal
Every entry page (record, term, class, property) has a "Same as" panel: its own links (an entry in the app opens its page, else the
web address) and, read-only, "Linked from other projects"; editors add a link in a dialog that shows both classes and the chain of
existing same-as links before saving (ADR-0028 § 11–12). Split from WP-140.

## Read first
`docs/adr/0028-records-are-things-forms-are-views.md` § 11–12; `docs/work-packages/WP-140-same-as-links-api.md` § Tasks 3–4;
`frontend/src/components/record-form/record-picker.tsx` (after WP-160); `frontend/src/components/resources/resource-detail.tsx`;
`frontend/src/components/records/record-editor.tsx`; `frontend/src/components/resources/edit/ref-input.tsx`; `docs/design/ui-glossary.md`.

## Seams
- Records: the panel writes `sameAs`/`seeAlso` through the normal record update (`updated_at` lock, merge dialog on 409).
- Terms, classes, properties: the panel writes `exactMatch`/`closeMatch`/`equivalentClass`/`equivalentProperty` through the resource
  update; the generic editor (`ref-input.tsx`) stops showing those keys so there is one place to edit them; `resource-edit.test.tsx`.
- Query cache: saving invalidates the entry and its `same-as` query.

## Tasks
1. `useSameAs(slug, entry)` and `useSameAsChain(uri)` over the generated client.
2. `SameAsPanel` (`components/same-as/`): own links grouped by kind ("The same thing" / "Describes the same thing, not checked";
   for terms "Exact match" / "Close match"), each with name and project; links open the entry page when it is a readable app entry
   (`lib/urls.ts` existing check for others, `rel="noopener noreferrer"`); "Linked from other projects" read-only list.
3. `SameAsDialog`: search with the WP-160 picker (any class, record kinds) or a web address; before saving shows this entry's class
   and the target's class side by side (a hint when they differ) and the chain from `useSameAsChain`; the kind is chosen there.
4. Mount the panel on the record page and in `ResourceDetail` for terms, classes and properties.
5. i18n de + en, glossary ("same as"); tier-1 no-technical-text test (record page); `docs/STATUS.md` (Record pages line), `CHANGELOG.md`.

## Acceptance criteria
- On a record, "Add same as" → pick B's vase → dialog shows "Sample" here and "Object" there and B's own same-as links → save; the
  panel lists it under "The same thing".
- B's vase page lists A's record under "Linked from other projects" for a member of A.
- A term's panel edits `exactMatch`; the generic term editor no longer shows that field.

## Tests required
vitest: panel lists own and incoming, dialog shows both classes and the chain, save writes the right key per kind, 409 merge path,
viewers see no add button, no-technical-text.

## Out of scope
Backend (WP-140); suggesting matches before creating a record (WP-140 D3); merged export (WP-143).

## Decisions
- D1: One place to edit. **Recommendation: the panel replaces the generic fields** `exactMatch`/`closeMatch`/`equivalentClass`/
  `equivalentProperty` in the resource editor (they stay in CSV import/export unchanged).

## Human steps
none

## Result
