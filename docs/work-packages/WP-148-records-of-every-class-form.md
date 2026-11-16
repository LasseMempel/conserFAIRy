# WP-148: Records of every class form, with addresses

Status: done

Tier: strong+review   ·   Depends on: WP-134   ·   Size: M (one commit series)

## Goal
A documentation project holds records of every class its pinned form covers; each record has the address `<word>/<id>` (identifier
field value or UUID) and is validated against its own class form; `list`/`reference` fields hold references to other records; the
export writes every record under its address with its own class.

## Read first
`docs/adr/0028-records-are-things-forms-are-views.md` § 1–4, 8; `docs/domain-model.md` § Resources and links (`Resource`), § Resource
data format, § Identifiers (records line); `backend/core/services/records.py` (`RecordService`, `PinnedProfile`);
`backend/core/services/profile_schema.py`; `backend/core/api/records.py`; `backend/core/services/exporters/records.py`.

## Seams
- Schema endpoint and its ETag: one schema per class (`?class=`), ETag includes the class; `tests_records.py`.
- Re-pin (`RecordService.revalidate`, `ProfileService.pin`): each record against the class form of its `type`; a record whose class
  has no class form in the new release does not fit; `tests_records.py`, `tests_record_locks.py`.
- Releases: `ReleaseService.contains` and snapshots use `local_id` with `/`; `tests_releases.py`.
- Record export and SHACL report: tree per record type, references → record URIs; `tests_exports.py`.
- Permissions sweep (`tests_permissions_sweep.py`) builds requests for the changed paths from the OpenAPI schema.
- `seed_example`: records get `<word>/<uuid>` addresses (KuR form has no identifier field yet); `tests_demo.py`.
- Frontend: generated client types change (`make api`); existing record pages keep working with the default class (route change: WP-135);
  `records.test.tsx`.

## Tasks
1. `RecordService.create(data, class_iri=None)`: class form by class (default: `default_class`; unknown → 422 `record.class_unknown`),
   address from word + identifier (D6: normalised, else UUID4), clash → 409 `record.address_taken` with a hint.
   `update` keeps the address (changes: WP-141).
2. `PinnedProfile.class_form(class_iri)`, a tree and validator per class form; `label_keys` per class form.
3. `profile_schema.py`: `nesting` `reference` → reference value (`$defs/reference`); a `list` field is a view of the child's back
   reference and has no key in the parent's data or schemas (D11), no "missing" warning until WP-155 (D12). Profile validation (WP-134
   schema) refuses a `list` field whose `target_class` has no class form or whose child class form lacks the matching back reference
   (D3); a `reference` field may target a class without class form (it then holds `{uri}`/`{identifier}`, D10).
4. API: record routes take the address as path (`{path:record_id}`, D5); `GET records/schema?class=`; `POST records` takes `class`;
   `GET records?type=&q=` (`q`: address or label, for "pick existing", D9). `make api`.
5. `revalidate`: per record its class form; `identifiers()` walks every class form.
6. `RecordRdfWriter`: `rdf:type` = record type, tree of its class form, `{ref}` → `namespace + local_id`; SHACL report maps results by
   record. `docs/STATUS.md`, `CHANGELOG.md`.

## Acceptance criteria
- With a form of `Object` (word `object`, identifier field) and `Intervention` (no identifier): creating an object with identifier
  `INV 12/3` gives `object/INV-12-3`; an intervention gets `intervention/<uuid>`; a second `INV 12/3` object → 409.
- `GET records/object/INV-12-3` returns it; an intervention without its mandatory field saves with a warning; a structure error blocks.
- The export has `<ns>object/INV-12-3 a :Object` and the intervention's reference as that URI, not a blank node.
- Re-pin to a release without the `Intervention` class form → 409 naming the intervention records.

## Tests required
Address rules (normalisation, UUID fallback, clash, empty word); per-class validation; schema per class; re-pin per class; export and
report of two classes; permission tests for every changed endpoint (member allowed; viewer, stranger, anonymous denied for writes;
private project 404 for reads).

## Out of scope
`ResourceLink` rows, linked-list reads, delete rules (WP-155); address changes and word changes after a release (WP-141); search across
projects (WP-139); frontend pages (WP-135).

## Review focus
Identifier normalisation cannot produce `..`, empty segments, or characters outside the URI-safe set (ADR-0018, URI building); the
path parameter cannot reach another project; `q` uses the ORM only (no string-built SQL).

## Decisions
Batch Things slice, approved by the human 2026-11-15 ("Set ready"; D1: the split into 134, 148, 155, 135, 156).
- D3 (human 2026-11-15, as recommended): a linked list is stored in the child; the child class form holds a *pick existing* back reference to the parent; the parent stores nothing; a `list` field without it is refused.
- D5 (as recommended): the address is path segments (`records/object/INV-12-3`, `{path:record_id}`).
- D6 (as recommended): address fixed at creation (changes: WP-141); id = identifier with characters outside `A–Z a–z 0–9 . _ ~ -` replaced by `-`, else UUID4; clash 409.
- D9 (as recommended): `GET records?type=&q=`, project only, matches address or name.
Human 2026-11-16 (Q115, all as recommended):
- D10: a `list` field needs a class form of its target with the back reference; a `reference` field does not (without one it holds only
  `{uri}`/`{identifier}`, "create new here" only where a class form exists). KuR stays valid; no seed change in this batch (WP-142 reseeds).
- D11: the parent stores nothing for a linked list: the list field has no key in the parent's data or structure schema (a view only).
- D12: a mandatory `list` field raises no warning on the parent until WP-155 adds the count check (ADR-0028 § 8).
- D13: address id from the identifier: each run of characters outside `A–Z a–z 0–9 . _ ~ -` → one `-`, runs of `.` → one `.`, leading
  and trailing `-`/`.` trimmed, at most 200 characters, case kept; empty result or a value that is not a single text/number → UUID4;
  a normalised clash → 409 `record.address_taken` with a hint.

## Human steps
After the batch: `make db-reset && make demo`.

## Result
Done 2026-11-16. New: `services/record_forms.py` (`PinnedProfile` with one `FormView` per class form, `label_keys`, `check_text`,
moved out of `records.py`), `services/record_addresses.py` (`RecordAddress`, `ADDRESS_PATTERN`), `ProfileFit` in `record_fit.py`,
`tests_record_classes.py`. Changed: `records.py` (create by class, addresses, `q`, per-class revalidate and suggestions),
`schemas/profiles.py` (nesting `list`, linked-list rule), `profile_tree.py` (no `list` keys), records/exports API (address paths,
`?class=`, `q`; exports router first), `RecordRdfWriter` and `RecordExportService` (type per record, `sh:targetNode`).
Deviations and notes for the review:
- Q57's fix (type follows the new default class on re-pin) is replaced by the Seam rule: a record of a class without class form
  does not fit; `tests_audit.py` and `tests_record_locks.py` assert that now.
- With an empty word, the ids `schema` and `identifiers` are refused (`record.address_taken`): they would be shadowed by fixed routes.
- SHACL report: root shapes target the exported records by `sh:targetNode` instead of `sh:targetClass`; otherwise a referenced
  record (typed by the reference) or an identifier-only thing would be validated as a record.
- `ProfileTree` leaves out `list` fields, so the SHACL profile export omits them (Q116, for WP-142).
- Frontend: route `records/*` and export links that keep `/`, so record pages work with addresses until WP-135.
No seed change: `seed_example` records get `<word>/<uuid>` addresses (word of the KuR class form; it has no identifier field yet).

## Review
2026-11-16, reviewer: Claude (Opus 5.5), fresh session; diff `reviewed..7f02ac1` (checklist 1–12).
- Review focus: `RecordAddress.normalise` cannot produce `..`, empty segments or unsafe characters (dot runs collapse, ends trimmed,
  cut then trimmed again); the path parameter is checked by `ADDRESS_PATTERN` and looked up with `project=self.project` only (test with
  a record of another project: 404); `q` is ORM-only (`icontains`, `KeyTextTransform`), so `%`/`_` are escaped by Django.
- Seams looked at: `records.py` create/update/delete/revalidate/identifiers, `record_fit.ProfileFit`, `record_export.targeted` and
  `RecordRdfWriter.add`, router order in `api/__init__.py` (export/shacl before the record catch-all), `tests_permissions_sweep.py`.
  Address clashes are checked under the project lock (ADR-0024 A4).
- Finding 1 (check 12, fixed): the audit matrix had no entry for the new constructs. Added
  `test_reference_to_another_record_conforms_in_both_reports` (a `{ref}` agrees in both reports; passes) and the strict xfail
  `test_mandatory_linked_list_is_missing_in_both_reports` (diverges because of Q116; Q116 row extended).
- Finding 2 (fixed, small): `PinnedClassForm.word` said "may be empty" in the OpenAPI description, stale since WP-157; reworded, `make api`.
Verdict: **pass** (after the fixes above).
