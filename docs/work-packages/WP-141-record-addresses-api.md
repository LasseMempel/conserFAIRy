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
  name and show "no longer available" (WP-160) (D1).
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
4. Word rule (D4): no change in code; `docs/domain-model.md` § Profiles and records says a word change names only new records.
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
- D1: Other projects linking to an unreleased record whose address changes. **Recommendation: detach** (as delete; they keep the
  stored name, "no longer available"); unreleased records are work in progress. Alternative: refuse the change while foreign links exist.
- D2: Released record, identifier changed. **Recommendation: 409 and an explicit `replace` call**, so the user decides in the editor
  (WP-163); the server never deprecates on a plain save.
- D3: Deprecated records in lists. **Recommendation: hidden by default**, shown with a filter; their pages stay reachable.
- D4: Word rule of ADR-0028 § 2 ("editable until the first release that contains a record with it"). The word lives in the form,
  the records in documentation projects, and addresses are fixed at creation, so existing records never change with the word.
  **Recommendation: no lock in the designer**, a hint there that existing records keep their addresses (WP-163).

## Human steps
none

## Result

## Review
