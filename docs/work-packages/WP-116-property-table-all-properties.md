# WP-116: The ontology property table shows every property

Status: ready

Tier: cheap   ·   Depends on: WP-080   ·   Size: S (one commit series)

## Goal
The property table of a data model never cuts properties off silently (Q86, human 2026-11-13). Today it asks for one page of 500
per kind (`property-table.tsx`, `LIMIT`); an ontology with more object or datatype properties loses the rest without a hint.

## Read first
`docs/archive/decided-questions.md` Q86; `frontend/src/components/ontology/property-table.tsx`;
`frontend/src/hooks/use-resources.ts` (`useResourcePage`); `frontend/src/components/vocabulary/concept-table.tsx` (existing pager).

## Seams
- The page response carries `count` (ninja `LimitOffsetPagination`) → the table compares it with what it loaded; test with a mocked count of 501.
- Server cap stays 500 (`NINJA_PAGINATION_MAX_LIMIT`, WP-080) → no backend change.
- Detail panel and labels (`useMergedTree`) unchanged.

## Tasks
1. Load all pages per kind (`useInfiniteQuery` or successive offsets of 500) until `count` is reached, or page the table like
   `concept-table.tsx` (D1).
2. Show the total ("{{count}} properties") so the number is always visible; i18n de + en.
3. Tests in `property-table.test.tsx`.

## Acceptance criteria
- Mocked 501 object properties → all 501 reachable in the table, total shown (test).
- Fewer than 500 → one request per kind as today (test).

## Tests required
vitest + RTL as above.

## Out of scope
Server-side sorting or filters; virtualised rendering.

## Decisions
Decided (human, 2026-11-13): as recommended.
- D1 All pages loaded (ontologies rarely exceed a few hundred properties; keeps client-side sort) vs. a pager. Decided:
  load all pages, show the total.

## Human steps
None.
