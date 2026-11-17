# WP-140: Same as and connections (API)

Status: done   <!-- ready set by the human 2026-11-17 ("set Things 2 to ready") -->

Tier: strong +review   ·   Depends on: WP-133, WP-139   ·   Size: M (one commit series)

## Goal
Records hold `sameAs` and `seeAlso` (lists of references outside the form's fields), stored, linked and exported like other
links; every entry (record, term, class, property) answers which entries of readable projects link to it, grouped by relation
("Connections", ADR-0028 § 11–12 as amended 2026-11-17). The record form section and the Connections section are WP-162.

## Read first
`docs/adr/0028-records-are-things-forms-are-views.md` § 11–13; `docs/domain-model.md` § Resource data format (the "Same as"
line); `backend/core/services/profile_schema.py` (record structure schema, entity reference); `backend/core/services/record_links.py`
(`collect`, `_edge`); `backend/core/services/record_export.py`; `backend/core/services/graph.py` (`referrers`);
`backend/core/permissions.py` (`visible_projects`); `backend/core/api/resources.py`.

## Seams
- Record structure schema: `sameAs`/`seeAlso` top-level keys, each a list (≤ 50) of `{ref}` | `{uri, label}` (WP-139 shape);
  `SCHEMA_VERSION` bump; `tests_profile_schema.py`, `record-schemas.json` fixture regenerated (`tests_record_fixture.py`).
- `RecordLinks.collect` writes `owl:sameAs` / `rdfs:seeAlso` `ResourceLink` rows; a delete of the target detaches foreign rows
  (existing `detach_foreign_links`); `tests_record_links.py`.
- RDF export writes both properties (URI only, never the label); `tests_exports.py`. Inferred merging stays out (WP-143).
- Connections read every `ResourceLink` row whose target is the entry (all properties, records and ontology/vocabulary rows alike),
  through `GraphService` (ADR-0015); concepts' `exactMatch`, classes' `equivalentClass`, `subClassOf`, record term values … all
  appear without per-kind code.
- Visibility: only rows whose source project is in `visible_projects`; counts never include unreadable projects; sweep entries in
  `tests_permissions_sweep.py`.

## Tasks
1. Structure schema and validator accept `sameAs`, `seeAlso` on every class form (not fields: no obligation, no SHACL shape);
   a link to the record itself is refused (`record.same_as_self`).
2. `RecordLinks.collect` adds the rows; `record_export.py` writes the triples.
3. `GraphService.incoming(resource, visible, limit)`: rows from other projects pointing to `resource`, grouped by property, newest
   first, ≤ 20 per group and ≤ 10 groups, with the total per group (parameterized ORM/SQL, readable projects only).
4. `ConnectionsService` (`core/services/entry_connections.py`): per group the property (plain label from the registry or the
   ontology, e.g. "the same thing", "uses this term", "is a kind of this class") and the entries `{project_title, slug, local_id,
   label, kind}`; names via `RecordService.label` / resource labels.
5. `GET /api/projects/{slug}/resources/{id}/connections` and `GET /api/projects/{slug}/records/{path}/connections`
   → `{groups: [{property, label, total, entries: [...]}]}`.
6. `docs/STATUS.md` (Records line), `CHANGELOG.md`; `make api-check`.

## Acceptance criteria
- Saving a record with `sameAs: [{uri: <B's vase>, label: {...}}]` writes an `owl:sameAs` row and triple; the target in B is unchanged.
- B's vase lists A's record under "the same thing" for a member of A and B; for a user who cannot read A the group is missing.
- A term used in records of two readable projects shows one group "uses this term" with both records and the right total.

## Tests required
pytest `core/tests_entry_connections.py`: schema accepts/refuses (self link, > 50, label too long), rows and export, connections per
visibility (anonymous, non-member, member), grouping and caps, a term and a class through the resource endpoint; permission tests of
both endpoints (allowed and denied) and sweep entries.

## Out of scope
UI (WP-162); merged or inferred export (WP-143); chains of same-as links (backlog: triple store and reasoning); match suggestions
before creating a record (dropped, ADR-0028 § 11 amended).

## Review focus
`visible_projects` in every query of the connections; bounded result (groups, entries); no label read back from a foreign target.

## Decisions
- D1: `sameAs`/`seeAlso` are top-level keys of every record, outside the class form's fields. (human, 2026-11-17: as recommended)
- D2: No chain of same-as links; the entry shows only statements about itself, users follow links. Chains → backlog (triple store
  and reasoning). (human, 2026-11-17)
- D3: No match suggestion before creating a record: every project creates its own record and links the other one. (human, 2026-11-17)
- D4: "Linked from other projects" becomes **Connections**: every incoming link from readable projects, grouped by relation, to
  show what linking makes visible. (human, 2026-11-17)

## Human steps
none

## Result
- Schema: `LINK_KEYS`/`LINKS_MAX` in `profile_schema.py`, `$defs/link` = `{ref}` | `{uri, label}`, `SCHEMA_VERSION` 8; no UI
  schema entry (WP-162). `RecordLinks.collect(…, address=)` writes the rows and refuses a self link (`record.same_as_self`,
  de + en text); the exporter writes URI-only triples.
- `GraphService.incoming(resource, uri, visible, groups, per_group)`; `ConnectionsService` in `core/services/entry_connections.py`.
  Group: `property`, `inverse`, `name` (registry or `sameAs`/`seeAlso`, for the UI's plain words), `label` (ontology label from
  a readable project), `total`, `entries` `{project_title, slug, local_id, label, kind}`; labels are text (English, else first).
- Resource endpoint is `resources/item/connections?local_id=` (local ids may be URIs, as every resource route).
- Deviation: unresolved rows count by the entry's URI, because term values never store a target (WP-155 D8) and another project's
  record address never resolves (`UriBuilder.parse`, Q127). The detach on delete therefore never meets a cross-project record row.

## Review
- 2026-11-17, reviewer: Claude (Opus 5.5), fresh session, checklist 1–12 on `reviewed..HEAD`.
- Scope, acceptance criteria and tests: met (`tests_entry_connections.py`, both endpoints allowed/denied, sweep).
- Visibility: `GraphService.incoming` filters `source__project__in=visible`; property labels and linking names are read from
  visible projects only; the entry itself is authorized by `_service`/`_project`. Bounded: ≤ 10 groups × ≤ 20 entries, one count
  query plus one per group.
- Finding 1 (small, fixed): `ConnectionsService` built `RecordNames` (profile tree, data model chain) once **per linking project**,
  so a term used in records of many projects on the same profile rebuilt the same chain for every project, on an anonymous
  endpoint. Now cached per pinned release, as `RecordSearch` does (`entry_connections.py` `_record_name`); test
  `test_names_are_built_once_per_pinned_release` (fails on the old code).
- Self link: checked on create and update; the re-pin re-collect (`strict=False`, no `address`) cannot raise it.
- Seams looked at: `record_links.py`, `exporters/records.py` (`_same`: URI only, `is_valid_iri`), `profile_schema.py`
  (`LINK_KEYS`, a field of the same key wins), `graph.py`, `api/resources.py`, `api/records.py` (route order before `records/{path}`).
- Note (open): Q127 (cross-project addresses never resolve) stays open as recorded; name cost → Q128.
- Verdict: **pass** (after the fix).
