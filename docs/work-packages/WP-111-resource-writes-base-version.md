# WP-111: Resource writes carry their base version (editing, API part)

Status: done

Tier: strong+review   ·   Depends on: WP-021, WP-078   ·   Size: S (one commit series)

## Goal
The resource write endpoints are safe for an editor in the browser: an edit or deprecation is refused (409 with the current
resource) when someone else changed the resource since it was read (ADR-0024). Other projects see only released content of a
vocabulary, both in links (Q82) and in the browse tree (Q81). This is the API part of the old row 111; the form is WP-114,
deprecate/delete dialogs WP-115.

## Read first
`docs/adr/0024-writes-carry-their-base-version.md` § Decision; `docs/adr/0025-platform-uris-versions-and-upgrades.md` § B4;
`docs/archive/decided-questions.md` Q81, Q82; `backend/core/services/resources.py` (`ResourceService.update`, `deprecate`);
`backend/core/api/resources.py` (`update_resource`, `deprecate_resource`, `resource_tree`);
`backend/core/services/records.py` (`RecordService.update`: the `updated_at` lock to copy); `backend/core/services/links.py`
(`LinkBuilder._defining`); `backend/core/services/sources/` (`InternalAdapter`: the released set).

## Seams
- Record editor uses the same `updated_at` lock → reuse its millisecond comparison (one helper, not a copy); `core/tests` of records stay green.
- Importers and `EditionWriter` write through `bulk_create` / their own path, never `update` → unaffected (edition import tests).
- `ResourceLink` rows written by `_write_links` → a 409 must happen before links are rewritten (test: stale PUT leaves links unchanged).
- `LinkBuilder` is also used by `bulk_create` (imports): Q82 must not refuse links inside the defining project itself → test both.
- Tree of other projects (WP-097 browse via `InternalAdapter`/sources roots) → Q81 test: released child of an unreleased parent is a root there.
- Frontend: no writer exists yet; the generated client changes (`make api`, `make api-check`).

## Tasks
1. `ResourceUpdate` and `DeprecateIn` gain a required `updated_at` (the value the client read, D2). `ResourceService.update` and
   `deprecate` lock the resource row (`select_for_update`), compare with the shared millisecond helper and raise
   `Conflict(code="resource.stale", extra={"current": <ResourceOut>})` before any write. Delete keeps no base (D2).
2. Q82: `LinkBuilder` resolves a platform URI of **another** project only to resources in that project's latest release (same set
   as `InternalAdapter`); unreleased → the existing "not found / kept as URI" path. Own project unchanged.
3. Q81: in the browse tree that other projects see, a released concept whose parent is not released is a root.
4. Error codes de + en for `resource.stale` (UI text is WP-114's; add the key now so the code is translated).
5. `make api`; `docs/STATUS.md` line on `PUT …/resources/item` (now locked). Q81, Q82 are already decided (archive).

## Acceptance criteria
- PUT with the `updated_at` just read → 200; again with the same old value after a second PUT → 409, body has `code` and `current`.
- Deprecate with a stale `updated_at` → 409; status unchanged.
- A stale PUT leaves data and `ResourceLink` rows untouched.
- A reference from project B to an unreleased concept of A is not linked to it; after A releases it, it is.
- Other projects' tree of A shows a released concept with an unreleased parent as a root (Q81).
- `make api-check` passes.

## Tests required
Lock: fresh/stale for PUT and deprecate; permission tests for both endpoints (editor allowed, viewer and stranger denied) stay
or are added; Q81 and Q82 tests as above.

## Out of scope
Any UI (WP-114, WP-115). Locks for create/delete. Changing the record lock.

## Review focus
Lock taken before validation side effects; one shared timestamp helper; Q82 filter does not leak whether an unreleased concept exists
(refusals name no project, WP-096).

## Decisions
Decided (human, 2026-11-13): all as recommended (human: "do as recommended").
- D1 (Q81, Q82): as recommended in `docs/archive/decided-questions.md` (released content only for other projects). Decided: yes.
- D2 Base version = `updated_at` of the resource (like records), required on PUT and deprecate; delete needs none (it is refused
  while released or referenced anyway). No new field. Decided: yes.

## Human steps
None.

## Review
2026-11-13, Claude Opus 5.5 (batch review Editing 1: WP-111, WP-040, WP-094, WP-112; `reviewed..HEAD`, `make tested` covers HEAD).
- Lock: `ResourceService._locked` takes `select_for_update` and compares through the shared `BaseVersion` (records use the same helper)
  before validation and `_write_links`; the stale-PUT test asserts data and `ResourceLink` rows unchanged. Delete keeps no base (D2).
- Q82 (`links.py:_defining`): another project's platform URI resolves only within `ReleaseService.latest_local_ids`; unreleased and
  unknown take the same path (link kept as URI, no error text), so nothing reveals that an unreleased concept exists. Own project and
  `bulk_create` unchanged (test).
- Q81: `GraphService.roots(parents=released)`; `has_children` now counts released children only, which also changes the `select: leaf`
  binding check (`sources/bindings.py:40`) in line with ADR-0025 B4.
- Seams looked at: `records.py` (lock), `sources/internal.py`, `sources/bindings.py`, `links.py` callers (`resources.py`, `editions.py`).
- Note (pre-existing, not from this package): `has_children` also counts deprecated released children, while `children()` hides them →
  open-questions Q92.
Verdict: **pass**.
