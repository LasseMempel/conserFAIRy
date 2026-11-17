# WP-139: Picking things across projects (API)

Status: done   <!-- ready set by the human 2026-11-17 ("set Things 2 to ready") -->

Tier: strong +review   ·   Depends on: WP-135, WP-137   ·   Size: M (one commit series)

## Goal
Records have names from the ontology's name properties (else class and key values), and one search finds things to pick in this
project, then in other documentation projects the user can read, then in public ones (ADR-0028 § 6). A pick from another project
is stored as `{uri, label}` with the name as it was (§ 7). Split from the roadmap row: the picker UI is WP-160.

## Read first
`docs/adr/0028-records-are-things-forms-are-views.md` § 6–7; `docs/domain-model.md` § Resource data format (the "References" lines);
`backend/core/services/records.py` (`records`, `_matching`, `label`, `describe`); `backend/core/services/record_forms.py`
(`label_keys`); `backend/core/services/record_links.py` (`_edge`); `backend/core/services/naming_properties.py` (WP-137);
`backend/core/api/records.py`; `backend/core/permissions.py` (`visible_projects`).

## Seams
- Record name (`RecordService.label`): record list, record page title, linked lists (`RecordLinks.linked`), `q` search; tests in
  `tests_records.py`, `tests_record_links.py`.
- `{uri, label}` in entity fields: structure schema (`profile_schema.py`, entity reference), validator, `RecordLinks._edge` (row by
  `uri`, label ignored), RDF export (`record_export.py`: the URI only); `tests_profile_schema.py`, `tests_record_links.py`, `tests_exports.py`.
- Visibility: the cross-project search uses `ProjectPermissions.visible_projects`; a private project of others never appears, also
  not through counts or timing-relevant errors; `tests_record_search.py`.
- Permission sweep: the new operation gets its minimal request in `tests_permissions_sweep.py`.

## Tasks
1. Name keys per class form: the first single text field whose path starts at a property with role `name` (WP-137, incl. the inner
   `P1 → E41 → P190` step), else today's first single text field (`label_keys`). Reads the release chain once per pinned profile.
2. Name fallback when the value is empty: class label + up to two key values (first date field, first term field label, linked
   parent's name), joined with " · "; `RecordOut.label` stays the field, `name_parts` is not added (D2).
3. Entity references accept `{uri, label}` (label: lang map ≤ 500 characters per value, ADR-0018); the structure schema, the
   validator and `_edge` follow; the label is never read back from the target.
4. `GET /api/records/search?q=&class=` (new router function in `core/api/records.py`, `auth=None`): groups in order `project`
   (`slug` given: that project), `readable` (documentation projects the user is a member of), `public` (public documentation
   projects); each group ≤ 20 hits of the class (or its subclasses in the pinned release), each hit `{uri, label, project_title,
   class_label}`; at most 50 projects per group are searched (D1). `organisation` comes with WP-102 (D3).
5. `q` also matches the identifier value and the address (as today); min length 2.
6. `docs/STATUS.md` (Records line), `CHANGELOG.md`; `make api-check`.

## Acceptance criteria
- A record whose class form has an `rdfs:label` field is named by it even when another text field comes first.
- A record with an empty name shows "Object · 2024-03-01 · Wood" (class label, date, term).
- Searching "Vase" from project A lists A's vase first, then one in B (member), then one in public C; a private project D of
  someone else is never listed.
- Saving `{uri: <C's vase>, label: {de: "Vase"}}` keeps the label after C renames its record.

## Tests required
pytest `core/tests_record_search.py`: group order, class filter with subclasses, private project hidden (anonymous, non-member,
member), caps; names (name property first, fallback parts); `{uri, label}` accepted and over-long label refused; permission test of
the new endpoint (anonymous sees only public, member sees own) and sweep entry.

## Out of scope
Picker UI (WP-160); organisations (WP-101, WP-102); same-as links (WP-140); remote addresses lookup.

## Review focus
`visible_projects` in every branch of the search; no unbounded loop over public projects; label input limits (ADR-0018).

## Decisions
- D1: Name search across projects. **Recommendation: per project with its pinned name keys, at most 50 projects per group, newest
  first** (no schema change; enough for the demo and the first institutions). Alternative: a stored name column on `Resource` with a
  trigram index (domain model change; one query for all projects) — a roadmap row once public projects grow.
- D2: Fallback name parts. **Recommendation: computed on read only**, not stored (they change with the parent).
- D3: Organisations do not exist yet (WP-101/102 are drafts). **Recommendation: leave the organisation group out**; WP-102 adds it
  between `readable` and `public` (named in its Tasks).

- Approved by the human 2026-11-16 ("Go!", all as recommended). Moved to the start of Things 2 with WP-160 (smaller Things 1).
- 2026-11-17 (human): picks from other projects are not limited to published records; no match suggestion before
  creating a record (ADR-0028 § 11 amended). No change to the tasks.

## Human steps
none

## Result
- `services/record_names.py` (`RecordNames`: name keys per class form, fallback, `matching`, `classes_of`) replaces
  `RecordService.label`/`label_keys`; `services/record_search.py` (`RecordSearch`); `search_router` in `core/api/records.py`
  mounted at `/api/records`. `PropertyCandidates.role(uri, value_class)` is public; `record_forms.first_keys` generalises the
  label walk.
- The name chain is read with public visibility (a name never depends on the reader). Fallback language: English, else the
  first (Q125). No throttle on the anonymous search (Q126, review).
- Sweep: `test_a_private_slug_in_the_query_shows_nothing` covers reads that take `slug` as a query parameter.

## Review
- 2026-11-17, reviewer: Claude (Opus 5.5), fresh session, checklist 1–12 on `reviewed..HEAD`.
- Scope, acceptance criteria and tests: met (`tests_record_search.py`, sweep `test_a_private_slug_in_the_query_shows_nothing`).
- Visibility: every group of `RecordSearch._projects` starts from `visible_projects`; `slug` of a private project of others gives
  an empty `project` group (sweep). Bounded: ≤ 50 projects per group, ≤ 20 hits, `RecordNames` cached per pinned release.
- Label input: `{uri, label}` uses `LANG_MAP` (≤ 500 characters per value, language tag pattern); the label is never read back
  (`_edge` by `uri`), never exported.
- Check 12: new audit row `test_links_elsewhere_and_same_as_conform_in_both_reports` (`core/tests_audit.py`): `{uri, label}` and
  same-as lists give no stored issue and no SHACL result, the stored name is not written.
- Seams looked at: `records.py` (list, describe, delete, re-pin), `record_links.py` (`collect`, re-pin path without `address`),
  `entry_connections.py`, `api/records.py`; no reader of the removed `label`/`label_keys` is left.
- Note (open): N+1 parent lookup in fallback names and unindexed name search → Q128; anonymous throttle stays Q126.
- Verdict: **pass**.
