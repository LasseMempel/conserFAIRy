# WP-186: Records are minted like every other resource

Status: done   <!-- ready set by the human 2026-11-20 ("yes" to the batch list, Prepare "Addresses and organisations") -->

Tier: strong+review   ·   Depends on: WP-141, WP-163   ·   Size: M (one commit series)

## Goal
A record's `local_id` is a notation like a concept's (ADR-0031 § 1–3), fixed when first saved; the identifier field, the address
following, the record `replace` action and the address dialog are gone; links to another project's record resolve like every other
link (absorbs the planned WP-166 and WP-169).

## Read first
`docs/adr/0031-one-life-cycle-for-every-address.md`; `docs/domain-model.md` § Resources and links (`Resource`), § Profiles and records
(class form); `backend/core/services/records.py` (`create`, `update`, `replace`); `backend/core/services/record_moves.py`;
`backend/core/services/resources.py` (`_local_id`); `backend/core/services/links.py` (`_defining`);
`backend/core/services/record_names.py`; `frontend/src/hooks/use-record-address.ts`.

## Seams
- `RecordNames` and `RecordSearch` read the identifier key path: fallback name = class label + notation, search matches name and
  notation → their tests.
- SHACL profile writer/reader (`exporters/shacl.py`, `importers/shacl.py`) write/read `cfy:identifierField` → round-trip test without it.
- `ProfileContent` validation and the form designer's class form settings set `identifier_field` → schema test, designer vitest.
- Record RDF export uses `UriBuilder.resource_uri` → export test with a notation URI.
- `LinkBuilder._defining` (also read by concept/class links): another project's record resolves if the writer can read its project,
  released or not (D1); everything else keeps Q82 → links test.
- Frontend record routes (`/p/:slug/records/<address>`, `RecordPage`) read `<word>/<id>` as the rest of the path → route test with a
  notation.
- KuR form generator `fixtures/build/` writes `cfy:identifierField` (seed change, Q109) → `make demo` loads.

## Tasks
1. `RecordService.create`: `local_id` from the shared notation path of `ResourceService` (`_local_id`: optional `notation` in the
   payload, else generated; one helper, not a copy). `update` never changes `local_id`.
2. Delete `RecordAddress`, the address-following and `replace` parts of `RecordMoves` (keep what deletion needs), the
   `POST …/records/{id}/replace` endpoint and the codes `record.address_*`, `record.not_released`, `record.address_unchanged`.
3. Delete `identifier_field` from the class form (schema, `ProfileContent`, `record_forms.py`, SHACL writer/reader, designer setting).
4. `RecordNames` fallback: class label + notation; `RecordSearch`: name or notation.
5. `LinkBuilder._defining`: records of another visible documentation project resolve released or not (D1); other kinds unchanged.
6. Frontend: record routes take the notation; delete `AddressDialog`, the address flow of `use-record-address.ts`, `keepIdentifier`,
   `normaliseId`, `lib/record-address.ts`, "Create a corrected record"; the identifier choice in the designer.
7. Seed change: `fixtures/build/build.py` stops writing `cfy:identifierField`; regenerate the KuR form; `seed_example` and
   `fixtures/examples/` follow; `make demo` loads.
8. `docs/STATUS.md` (records and
   record pages lines), `CHANGELOG.md`.

## Acceptance criteria
- A new record gets a 6-character notation (or the one typed in the create form); changing its identification number keeps the address.
- A record of project `b` picks a record of public project `a` (unreleased): the `ResourceLink` row has its `target`; for a stranger a
  private project's record stays unresolved.
- `rg "identifier_field|normaliseId|keepIdentifier|RecordAddress|address_released" backend frontend/src fixtures/build` finds nothing.

## Tests required
Record create (generated, typed, taken, invalid notation); update keeps the address; names and search; SHACL round trip; links
(cross-project record, private, concept links unchanged); frontend route and record editor tests; designer without identifier choice.

## Out of scope
Class form `word` (WP-188); deprecate with replacement for records and link inheritance (WP-189); CSV identity (Q139).

## Review focus
No path changes a record's `local_id` after creation; a private record is never a link target for a non-member; nothing of the
removed flow is left half (codes, i18n keys, routes).

## Decisions
- D1 Another project's record resolves whether or not it is released, if the writer can read its project (human, 2026-11-19). This
  is a named special case next to Q82 (released only for vocabulary and data model content, ADR-0025 B4): a picked record is a link
  to a thing, not reused published content.
- D2 No data migration; dev databases are reset (human, 2026-11-20).

## Human steps
`make db-reset && make demo` after the batch.

## Result
Done as specified. Choices made within the package:
- Fallback name = class label · notation · up to two key values (the key values of WP-139 stay after the notation).
- The create form of the UI has no notation input yet; the API takes `notation` (as for resources). The KuR mapping keeps its
  `kennung` column (not read) for Q139.
- Also removed as dead once the identifier field went: `ProfileTree.field_keys`, `lib/record-keys.ts`, `useIdentifyingProperties`,
  `FormsDraft.identifierOptions`. The designer's naming-word hint no longer says addresses start with it.

## Review
2026-11-22, batch reviewer (Claude Opus 5.5), diff `reviewed..e1cb49e` (`docs/review-checklist.md`).
- Checks 1–13 pass. `make tested` confirmed the batch-end run covers HEAD.
- Review focus: `local_id` is set only in `RecordService._insert` (`NotationGenerator.claim`, the same path as `ResourceService._local_id`);
  `update` saves `data`/`issues` only; no route takes `<word>/<id>` any more (record routes and exports use `NOTATION_PATTERN`).
  A private project's record is no link target for a stranger (`LinkBuilder._defining` starts from `visible_projects`; test
  `test_another_projects_record_resolves_only_for_readers`). `rg` for the removed codes, keys and helpers finds nothing (i18n included).
- Seams looked at: `record_names.py` (`matching`, fallback), `record_links.py` (`collect`, `_same`), `links.py::_defining`,
  `exporters/shacl.py`, `importers/shacl.py`, `api/exports.py`, `lib/records.ts` (`notationUnder`, readers `record-picker.tsx`,
  `use-records.ts::useRecordAt`), `App.tsx` / `RecordPage.tsx`.
- Note (resolved here): the Result does not name the deleted tests `core/tests_record_addresses.py`,
  `components/records/record-address.test.tsx`, `lib/record-keys.test.ts` and the identifier cases of `lib/forms-draft.test.ts`; the
  reason holds (they tested the removed address following, identifier field and replace action, replaced behaviour, ADR-0031).
- D1 is a named special case next to Q82 (two kinds only: documentation vs. content projects), no general rule needed (check 13).

Verdict: **pass**.
