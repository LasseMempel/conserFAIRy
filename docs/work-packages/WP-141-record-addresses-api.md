# WP-141: Record addresses (API)

Status: draft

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
- Own referrers: their `{ref}` values in `data` (nested parts and lists included) are rewritten to the new address in the same
  transaction, their `ResourceLink` rows and issues refreshed (`RecordLinks`); `tests_record_links.py`.
- Other projects' `{uri}` links to an unreleased record: detached like on delete (`detach_foreign_links`); they keep their stored
  name and address in their data (D1). Links from other projects to a replaced record are never changed (D2).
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
4. Word rule (D4): no code; `docs/domain-model.md` § Profiles and records (class form `word`) gets one sentence: a word changed in a
   newer form release names only records created after the re-pin; older records keep theirs (ADR-0028 § 2 as amended).
5. `docs/STATUS.md` (Records line), `CHANGELOG.md`; `make api-check`.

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

## Human steps
none

## Result

## Review
