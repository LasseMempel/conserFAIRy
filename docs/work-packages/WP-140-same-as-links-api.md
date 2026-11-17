# WP-140: Same as (API)

Status: draft

Tier: strong +review   ·   Depends on: WP-133, WP-139   ·   Size: M (one commit series)

## Goal
Records hold `sameAs` and `seeAlso` (lists of references outside the form's fields), stored, linked and exported like other
links; every entry (record, term, class, property) can be asked which entries of readable projects link to it as the same thing,
and what the chain of same-as links behind a target is (ADR-0028 § 11–13). The panel and link dialog are WP-162.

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
- Concepts `exactMatch`/`closeMatch`, classes `equivalentClass`, properties `equivalentProperty` already store and link (WP-133);
  the new read endpoint reads their rows too.
- Visibility: incoming links and chains list only projects in `visible_projects`; sweep entry in `tests_permissions_sweep.py`.

## Tasks
1. Structure schema and validator accept `sameAs`, `seeAlso` on every class form (not fields: no obligation, no SHACL shape);
   a link to the record itself is refused (`record.same_as_self`).
2. `RecordLinks.collect` adds the rows; `record_export.py` writes the triples.
3. `SameAsService` (`core/services/same_as.py`): per resource kind the same-as properties (records `sameAs`/`seeAlso`, concepts
   `exactMatch`/`closeMatch`, classes `equivalentClass`, properties `equivalentProperty`); `incoming(resource)` = rows of other
   readable projects whose target is this resource (≤ 50, newest first, each `{project_title, local_id, label, property}`);
   `chain(uri)` = the same-as links reachable from a target, breadth-first with a visited set, depth ≤ 3, ≤ 50 entries, readable
   projects only. Traversal through `GraphService` (new methods, parameterized, ADR-0015).
4. `GET /api/projects/{slug}/resources/{id}/same-as` and `GET /api/projects/{slug}/records/{path}/same-as` →
   `{own: [...], incoming: [...]}`; `GET /api/same-as/chain?uri=` → `{entries: [{uri, label, class_label, project_title}]}`.
5. `docs/domain-model.md` unchanged (fields exist); `docs/STATUS.md` (Records line), `CHANGELOG.md`; `make api-check`.

## Acceptance criteria
- Saving a record with `sameAs: [{uri: <B's vase>, label: {...}}]` writes an `owl:sameAs` row and triple; the target in B is unchanged.
- B's vase answers `incoming` with A's record for a member of A and B; for a user who cannot read A it lists nothing.
- A chain A → B → C (each `sameAs`) lists B and C from A; a cycle C → A ends the walk.

## Tests required
pytest `core/tests_same_as.py`: schema accepts/refuses (self link, > 50, label too long), rows and export, incoming per visibility
(anonymous, non-member, member), chain with cycle and caps, concepts and classes through the same endpoint; permission tests of
the three endpoints (allowed and denied) and sweep entries.

## Out of scope
UI (WP-162); merged or inferred export (WP-143); suggesting matches before creating a record (§ 11 first sentence; D3).

## Review focus
`visible_projects` in incoming and chain; bounded traversal (depth, count); no label read back from a foreign target.

## Decisions
- D1: Where `sameAs`/`seeAlso` live in record data. **Recommendation: top-level keys of every record**, outside the class form's
  fields (as the domain model says), so forms never need to configure them.
- D2: Chain depth. **Recommendation: depth 3, 50 entries**, readable projects only.
- D3: "Before a record is created, the picker search shows matches" (ADR-0028 § 11). **Recommendation: not in this pair**; the
  search exists after WP-139/160 and a new record can be linked afterwards; a backlog row if the human wants it in the create flow.

## Human steps
none

## Result

## Review
