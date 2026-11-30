# WP-238: Record page shows linked records nested

Status: ready   <!-- set on the human's instruction 2026-11-30 -->

Tier: strong   ·   Depends on: WP-228   ·   Size: M (one commit series)

## Goal
Opening any record shows the records linked to it nested below, each unfolding further (ADR-0028 § 4, amended 2026-11-26): a whole
documentation reads from its bundling record down; a record linked from several records is one record shown under each; a record
met again on the same path is shown as a link to its page, not unfolded again. Split from WP-228 (form vs page).

## Read first
- `docs/adr/0028-records-are-things-forms-are-views.md` § 4
- `frontend/src/components/records/record-editor.tsx` (read view), `frontend/src/components/records/linked-lists.tsx`
- `frontend/src/hooks/use-records.ts` (`useRecord`), `frontend/src/lib/record-classes.ts`
- `backend/core/schemas/records.py` (`RecordOut.linked`, `RecordOut.data`)

## Seams
- Record queries: each unfolded record is a normal record read (cached by id); a save invalidates them as today — `records.test.tsx`.
- Names: nested blocks show the server's `label` only (`RecordNames`), never addresses (ADR-0023, tier-1).
- No endpoint change.

## Tasks
1. `LinkedTree` component: per relation to records of the record's page (both kinds of WP-227), its linked records as blocks
   with name, page and a toggle; unfolding fetches that record and shows its own relations; the path of ids is carried down, a
   record already on it is a link.
2. Record page read view: the tree below the fields, replacing the flat linked lists (their "+ add" stays from WP-228).
3. Folding per D1; i18n de + en.

## Acceptance criteria
- KuR example: opening the Dokumentation shows its object and measures; unfolding a measure shows its interventions.
- A record reachable over two branches appears under both; a cycle ends in a link.
- No web address or code in the default view (no-technical-text test).

## Tests required
- `linked-tree.test.tsx`: unfold, shared record twice, repeat on path as a link, no technical text.

## Out of scope
Editing inside the tree; the graph view (WP-231).

## Decisions
- D1 **How much is open at first.** (a) the direct linked records listed by name, each unfolding on click; (b) the first two levels
  open; (c) everything open up to a cap. Recommendation (a): one request per click, the page stays short for large documentations. **Decided 2026-11-30 (human): (a).**

## Human steps
None.

## Result
