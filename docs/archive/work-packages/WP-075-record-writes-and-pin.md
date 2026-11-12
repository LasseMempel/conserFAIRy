# WP-075: Record writes and pin under one lock; record type follows the pin; resources API refuses documentation projects

Status: done

Tier: strong+review   ·   Depends on: WP-024   ·   Size: S (one commit series)

## Goal
A record is always validated against the form that is pinned when the write commits; after a re-pin every record has the root class
of the pinned form; a documentation project holds records and nothing else (ADR-0024 A4). Backend only; no API shape change.

## Read first
`docs/adr/0024-writes-carry-their-base-version.md` § A4; `docs/audit/2026-11/01-cross-cutting-correctness.md` § AUDIT-5, AUDIT-6,
AUDIT-7 (only these); `docs/domain-model.md` § Profiles and records; `backend/core/tests_audit.py` (tests AUDIT-5, 6, 7);
`backend/core/services/records.py` (`RecordService.profile`, `create`, `update`, `delete`, `revalidate`);
`backend/core/services/profiles.py` (`ProfileService.pin`); `backend/core/services/resources.py` (`_require_writable` and the
write methods).

## Seams
- Record write × concurrent pin: test AUDIT-5 (in-flight service instance) plus a two-transaction test (task 5).
- `Resource.type` × list filter `?type=` × RDF export (`RecordRdfWriter.add` types with the pinned root class): test AUDIT-6.
- Resources API × `RecordService` (every `Resource` row of a documentation project is treated as a record: list, export,
  `revalidate`): test AUDIT-7.
- Lock order: record writes already update the `Project` row last (`_bump_revision`); taking the row lock first changes the order,
  not the set of locks. `MembershipService` and `ReleaseService._create` lock the same row: check that no path takes a `Resource`
  row lock before the `Project` lock (`update` does today: `select_for_update` on the record first).
- Frontend: none (status codes unchanged for valid use; a write racing a pin now answers 422 with structure errors).

## Tasks
1. `RecordService`: `create`, `update` and `delete` lock the project row (`Project.objects.select_for_update()`) as their first
   statement and read the pinned release from the locked row; `profile()` no longer trusts `self.project` loaded by the caller.
   In `update` the project lock comes before the record lock.
2. `ProfileService.pin`: lock the documentation project row before `revalidate`; set the pin on the locked row.
3. `RecordService.revalidate`: set `type` of every record to the root class of the new release in the same `bulk_update` (Q57, D2).
4. `ResourceService`: every write method refuses documentation projects (`NotFound`, as `RecordService` refuses the other kinds);
   reads stay (D3). Records are deleted through `RecordService` only.
5. Tests (below); remove the `@audit(5)`, `@audit(6)`, `@audit(7)` markers in `core/tests_audit.py`.
6. `docs/STATUS.md` (Records line), `CHANGELOG.md`.

## Acceptance criteria
- The three audit tests pass without their xfail markers, unchanged in their assertions.
- A record create that waits for a running pin is validated against the new release (two transactions, `transaction=True` test).
- After a re-pin to a form with another root class, `GET …/records?type=<new class>` lists the records and the API returns the new type.
- `POST`, `PUT`, deprecate and `DELETE` on `/api/projects/{documentation}/resources…` answer 404; `GET` answers as before.
- `make test` passes.

## Tests required
Service: the audit tests; pin waits for a record write and sees it (and the reverse) with two connections; delete under the lock;
type update with issues recomputed in one statement. API: resources writes on a documentation project per method, allowed role
(editor: 404) and denied roles (viewer 403/404, anonymous 401) unchanged; existing record permission tests stay green.

## Out of scope
Browser side (WP-074); checking that a resource type fits the project kind in vocabulary, ontology and profile projects (note for
the backlog); migrating records to a changed form (Q43); `ResourceLink` rows for records (WP-042); cleaning existing databases (D4).

## Decisions
**Answered (human, 2026-11-11):** all as recommended; D2 decides Q57 (update the record type).

- **D1** Lock the project row for every record write. *Recommended:* the row is already written at the end of each record write
  (`revision`), so writes of one project serialize today; only the moment moves. Alternative: compare the pinned release id again
  before commit and retry (more code, same effect).
- **D2 (= Q57)** Re-pin to another root class: update `Resource.type`. *Recommended.* Alternative: refuse the pin while records
  exist (simpler, but a derived form with a renamed root class could then never be adopted).
- **D3** Resources API on documentation projects: writes 404, reads unchanged. *Recommended.* Alternative: reads 404 too (cleaner,
  but the generic browsers would need a guard; nothing in the UI calls them for documentation projects today).
- **D4** Rows that are already wrong (non-record rows in a documentation project, records that do not fit their pin): no data
  migration; only dev databases can have them. *Recommended.*

## Review focus
Lock order and deadlocks (record writes, pin, release, membership changes all lock the project row); that no code path still reads
the pinned release from a `Project` instance loaded before the lock; 404 for the resources API does not hide projects from members
(readers still get 200 on reads).

## Review
2026-11-12 · Claude Opus 5.5 (batch WP-075/072/074/096; diff since `reviewed`; `docs/review-checklist.md`) · `make test` green.
No findings. `create`/`update`/`delete` lock the project row first and read the pin from the locked row; `update` locks the project
before the record; `pin` locks the documentation row before `revalidate`, which sets `type` and `issues` in one `bulk_update`.
Lock order checked: record writes, pin, `ReleaseService._create` and membership changes all take the project row first and no path
locks a `Resource` row before it. The release snapshot reads the pin from the locked row. `ResourceService` refuses every write method
and `bulk_create` on documentation projects (404); reads are unchanged.

Verdict: **pass**.

## Human steps
None (ADR-0024 accepted, D1–D4 answered 2026-11-11).
