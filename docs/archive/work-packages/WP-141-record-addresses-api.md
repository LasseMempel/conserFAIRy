# WP-141: Record addresses (API)

Status: done

Tier: strong +review   ·   Depends on: WP-148   ·   Size: M (one commit series)

## Goal
A record that is in no release gets a new address when its identifier changes (own links follow); a released record keeps its
address, and a wrong one is fixed by "replace": a new record with the corrected address, the old one deprecated with `replaced_by`,
own links moved to the new one (ADR-0028 § 2, ADR-0004). The record editor part is WP-163.

## Read first
`docs/adr/0028-records-are-things-forms-are-views.md` § 2; `docs/domain-model.md` § Releases and deprecation;
`backend/core/services/records.py` (`create`, `update`, `delete`); `backend/core/services/record_addresses.py`;
`backend/core/services/record_links.py` (`collect`, `write`, `parent_ids`); `backend/core/services/graph.py` (`referrers`,
`detach_foreign_links`); `backend/core/services/resources.py` (`deprecate`); `backend/core/api/records.py`.

## Seams
- `records.py` (262 lines) is split first in its own commit (the address change and `replace` go into `RecordAddresses`/a
  new service module, not into `RecordService`), so no file passes 300 lines.
- Own referrers: their `{ref}` values in `data` (nested parts and lists included) are rewritten to the new address in the same
  transaction, their `ResourceLink` rows and issues refreshed (`RecordLinks`); `tests_record_links.py`.
- Other projects' `{uri}` links to an unreleased record: detached like on delete (`detach_foreign_links`); they keep their stored
  name and address in their data (D1). Today such links never resolve (Q127), so the call is a no-op for them; test it with a
  resolved row so it holds once Q127 is fixed. Links from other projects to a replaced record are never changed (D2).
- Release check: `ReleaseService.contains` (as `delete`); a re-pin or release running at the same time waits on the project lock.
- Record list and search: deprecated records are hidden by default (`status` filter, D3); `tests_records.py`.
- RDF export: a deprecated record gets `owl:deprecated true` and `dcterms:isReplacedBy`; `tests_exports.py`.

## Tasks
1. `RecordService.update`: compute the address from the new data; if it differs and the record is in no release, check the clash
   (`record.address_taken`), set `local_id`, rewrite own referrers (new `RecordLinks.rename(old, new)`); if it is released, keep the
   address and answer 409 `record.address_released` with `params: {address, wanted}` — the data is not saved (D2).
2. `RecordService.replace(record_id, data, loaded_at)` (`POST …/records/{path}/replace`): creates the new record from `data`
   (must give a different address), deprecates the old one with `replaced_by: {ref: new}`, moves own referrers to it; only for
   released records (`record.not_released` otherwise); one transaction, project lock first.
3. Deprecated records: refused by `update` (`record.deprecated`); `list_records` gets `status=active|deprecated|all` (default
   `active`); `RecordOut` gains `status` and `replaced_by`.
4. Anonymous search throttle (D5, Q126): `GET /api/records/search` gets its own `AnonymousThrottle` group
   (`ANONYMOUS_SEARCH`, 30/min per client address, signed-in users not throttled) in `core/api/throttles.py`; 429 in the
   service-error shape; test in `core/tests_limits.py` (anonymous throttled, signed-in not).
5. Word rule (D4): no code; `docs/domain-model.md` § Profiles and records (class form `word`) gets one sentence: a word changed in a
   newer form release names only records created after the re-pin; older records keep theirs (ADR-0028 § 2 as amended).
6. `docs/STATUS.md` (Records line), `CHANGELOG.md`; `make api-check`.

## Acceptance criteria
- An unreleased record `object/A1` saved with identifier "A2" is now `object/A2`; an intervention that linked to it links to `object/A2`.
- The same on a released record answers 409 `record.address_released`; `replace` then creates `object/A2`, `object/A1` is deprecated
  and replaced by it, and the intervention points to `object/A2`.
- The record list shows `object/A1` only with `status=deprecated` or `all`.

## Tests required
pytest `core/tests_record_addresses.py`: rename before release (clash refused, referrers rewritten incl. nested and list back
references, foreign link detached), released → 409, replace (deprecated, `replaced_by`, referrers moved, export triples), update of a
deprecated record refused; permission tests of `replace` (editor allowed; viewer, non-member, anonymous denied) and sweep entry.

## Out of scope
Record editor flow (WP-163); undeprecating; changing a record's class; renaming many records at once.

## Review focus
Referrer rewrite touches only own project rows; lock order (project → record → referrers) as WP-155 D7; no address built from
unvalidated input (`RecordAddress.normalise`).

## Decisions
Decided by the human 2026-11-17 (ADR-0028 § 2, § 7 amended):
- D1: Other projects linking to an unreleased record whose address changes: their link is detached as on delete, no warning; the
  linking project keeps name and address in its data.
- D2: Released record, identifier changed: 409 `record.address_released`, then an explicit `replace` (new record, old one deprecated
  and `replaced_by` the new one). Own links move to the new record (a corrected address of the same thing); links from other
  projects are never changed and stay on the replaced record (its `replaced_by` leads on; no "update link?" offer). Release
  snapshots keep the old record and links.
- D3: Replaced records are always kept (page reachable, "Replaced by"), hidden in lists by default.
- D4: No word lock: a word change names only new records after a re-pin; mixed words of one class in a project are accepted, without
  `owl:sameAs` between them (different things). Records are combined across form versions by class and properties.

Decided by the human 2026-11-17 (Things 3 prepare):
- D5: Q126: anonymous calls of the record search get their own per-address throttle (task 4); a proxy-level backstop and bot
  policy are WP-167.
- D6: Q127: other projects' record URIs are made resolvable in WP-166, not here; D1's detach is tested with a resolved row.

## Human steps
none

## Result
- `RecordMoves` (`services/record_moves.py`) holds the address rules: `wanted` (the record's own word + normalised identifier;
  none → address stays), `check_rename`, `renamed`, `replaced`; the referrer rewrite lives there instead of a
  `RecordLinks.rename` (it moves rows of other records, not the record's own). `RecordService.update`/`replace` orchestrate;
  `revalidate` moved to `RecordRevalidation` first so `records.py` stays at 272 lines.
- `replace` uses the old record's word, like a rename (the corrected address of the same thing).
- Codes: `record.address_released`, `record.not_released`, `record.address_unchanged`, `record.deprecated` (texts de + en).
- Search hides replaced records (no `status` parameter there).
- Q129 (decided by the human 2026-11-17): linked lists and their issues count only active records (`GraphService.linked`);
  `replace` refreshes the parents of the old and the new record.

## Review
2026-11-17, Claude Opus 5.5 (batch review Things 3, `docs/review-checklist.md`), diff `reviewed..HEAD` (WP-141 commits).
- Scope, criteria, permissions: all tasks done; every acceptance criterion has a test in `core/tests_record_addresses.py`;
  `replace` has the WRITERS test and is covered by the route sweep; anonymous search throttle tested in `core/tests_limits.py`.
- Review focus: the referrer rewrite filters `project=self.project` on referrers, link rows and `replaced_by` (`record_moves.py:307-325`);
  lock order project → record (`_locked`) → referrers (`select_for_update`, by pk) → parents (`refresh_parents`); releases lock the
  project row too (`releases.py:76`), so `ReleaseService.contains` cannot race a rename. Addresses come only from
  `RecordAddress.normalise`; `replaced_by` in the RDF writer is IRI-checked.
- Seams looked at: `GraphService.referrers`, `detach_foreign_links`, `linked`; `RecordLinks.write`/`rewrite`; `ResourceService.deprecate`
  (mirrors `replaced_by` as a link row, records do not); `RecordService.delete`; `RecordExportService`; `RecordSearch`. Referrers'
  `updated_at` is bumped, so an open copy of a referrer answers `record.stale` instead of writing the old address back.
- Check 12: the RDF writer gains `owl:deprecated`/`dcterms:isReplacedBy` only; the SHACL shapes are open, so no audit-matrix row is needed.
- **F1 (fixed):** `records.py` `delete`: a record's `replaced_by` is no `ResourceLink` row, so the unreleased replacement could be
  deleted and the replaced (read-only) record kept a dangling `replaced_by` and an `isReplacedBy` to nothing in the export. Fix: records
  naming it in `replaced_by` count as referrers (`record.referenced`); test
  `test_the_replacement_cannot_be_deleted_while_the_replaced_record_names_it` (failed on the old code).
- Verdict: **pass**.
