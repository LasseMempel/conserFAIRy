# WP-162: Same as and connections (UI)

Status: done

Tier: strong +review   ·   Depends on: WP-140, WP-160   ·   Size: S (one commit series)

## Goal
Records get "The same thing" and "Describes the same thing, not checked" as a last section of the record form and page; every entry
page (record, term, class, property) gets a read-only "Connections" section listing what other readable projects link to it, grouped
by relation (ADR-0028 § 11–12 as amended 2026-11-17). No new tab or panel: both live in the existing views. Split from WP-140.

## Read first
`docs/adr/0028-records-are-things-forms-are-views.md` § 11–12; `docs/work-packages/WP-140-same-as-links-api.md` § Tasks 1, 5;
`frontend/src/components/record-form/record-picker.tsx` (after WP-160); `frontend/src/components/record-form/record-form.tsx`;
`frontend/src/components/records/record-editor.tsx`; `frontend/src/components/resources/resource-detail.tsx`; `docs/design/ui-glossary.md`.

## Seams
- Record form: the two lists are saved with the record (`updated_at` lock, merge dialog on 409); they are not class form fields, so
  the generated form does not render them; the section is added by `RecordForm` around the generated part; `record-form.test.tsx`.
- Terms, classes and properties: `exactMatch`/`equivalentClass`/… stay in the existing edit forms; no change there.
- Query cache: saving a record invalidates its connections and those of the picked targets in this app.

## Tasks
1. `useConnections(slug, entry)` over the generated client.
2. Record form and page: section "Same as" with two repeatable pickers (WP-160 picker over any class, or a web address); the page
   shows the links (an entry in the app opens its page, else the address with `rel="noopener noreferrer"`).
3. `ConnectionsSection` (`components/connections/`): one group per relation with its plain label and total, up to 5 entries shown,
   "Show all" expands the rest; each entry with name and project, opening its page. Hidden when there are no groups.
4. Mount it on the record page and in `ResourceDetail` for terms, classes and properties.
5. i18n de + en, glossary ("same as", "connections"); tier-1 no-technical-text test (record page); `docs/STATUS.md` (Record pages
   line), `CHANGELOG.md`.

## Acceptance criteria
- On a record, "The same thing" → pick B's vase → save; the page lists it, and B's vase shows A's record under Connections.
- A term used in 12 records shows "Used in 12 records", 5 listed, "Show all" lists the rest.
- Viewers see both sections read-only.

## Tests required
vitest: same-as section saves both keys, 409 merge path, connections groups and expansion, empty state hidden, viewer read-only,
no-technical-text.

## Out of scope
Backend (WP-140); chains (backlog); merged export (WP-143).

## Decisions
- D1: No separate panel or tab; record same-as links in the record form, other kinds keep their fields, Connections in the existing
  views (human, 2026-11-17).
- D2: "Any class": `/api/records/search` with an empty `class` searches every class form (`RecordSearch`, no new endpoint); the
  endpoint's behaviour changes, so the tier gets `+review` (human, 2026-11-17, during implementation).

## Human steps
none

## Result
- `useConnections` / `invalidateConnections` in `hooks/use-connections.ts`; `invalidateRecords` refetches all connections (a
  record's targets can sit in any project). `ANY_CLASS` (`""`) in `hooks/use-records.ts`; `LINK_KEYS` in `lib/records.ts`.
- `SameAsSection` (`components/record-form/same-as-section.tsx`) is rendered by `RecordForm` after the groups (and in its section
  navigation) when the structure schema has `sameAs`; each list is the WP-160 picker per stored link plus one empty picker. The
  merge dialog names a conflicting list by its plain words instead of the pointer.
- `ConnectionsSection` (`components/connections/`): plain heading per group from `connections.relations.<name>` (record-only words
  for `sameAs`/`seeAlso`), else "Used in N <kind>" with the field's name; inverse groups use the fallback. Mounted in
  `RecordEditor` (existing records) and `ResourceBody` (terms, classes, properties).
- Backend: `RecordSearch.search` with an empty class = every class form (D2), test in `core/tests_record_search.py`.

## Review
- 2026-11-17, reviewer: Claude (Opus 5.5), fresh session, checklist 1–12 on `reviewed..HEAD`.
- Scope, acceptance criteria and tests: met (`connections-section.test.tsx`, `record-form.test.tsx`, `records.test.tsx`).
- Links: entries open in-app routes built from `slug` and the address / `?item=` (`URLSearchParams`); foreign addresses go through
  `safeHttpUrl` with `rel="noopener noreferrer"`; no `dangerouslySetInnerHTML`.
- Writes: both lists are saved with the record under its `updated_at` lock (merge dialog names them in plain words);
  `invalidateRecords` refetches all connections.
- Tier 1: Connections labels come from the registry words or the property's ontology label; CRM seed labels carry no codes.
- D2 (`class=""` searches every class form): covered by `test_no_class_searches_every_class_form`; same bounds as WP-139.
- Verdict: **pass**.
