# WP-099: A form moves to a newer version of its data model

Status: draft

Tier: strong   ·   Depends on: WP-022, WP-095   ·   Size: M (one commit series)

## Goal
The owner of an editable profile moves it to a newer release of its ontology after a compatibility report; a reusing ontology moves to
a newer release of what it builds on the same way (ADR-0025 B5).

## Read first
`docs/adr/0025-platform-uris-versions-and-upgrades.md` (B5); `backend/core/services/profiles.py`; `backend/core/services/profile_tree.py`;
`backend/core/services/releases.py` (snapshot format); `frontend/src/components/profile-editor/profile-designer.tsx`.

## Tasks
1. `UpgradeCheck` service: compares what is used (path steps, root class, target classes; for ontologies: reused elements) with a
   release snapshot **by resource URI, not `local_id`** (Q80); result: missing (blocks), deprecated (warns), fine.
2. `ProfileService.use_ontology_release(project, version, revision, dry_run)`: check, then set `ontology_release` (optimistic lock, ADR-0024).
3. Same for an ontology's `imports` entry (reused elements are updated from the new release).
4. API: `PUT /api/projects/{slug}/profile/ontology` and `PUT /api/projects/{slug}/imports/{project}` with `dry_run` (editor+).
5. Frontend: "A newer version of the data model is available" in the designer with the report (plain words; class names, not IRIs).
6. `docs/STATUS.md`, `CHANGELOG.md`.

## Acceptance criteria
- With a newer ontology release that still has every used class and property, the move succeeds and the next profile release names it.
- A release that lacks a used property is refused with the field labels that use it.
- Profile releases made before the move still name the old ontology release.

## Tests required
`UpgradeCheck` (missing, deprecated, fine), service with revision conflict, permission tests per endpoint, vitest for the report.

## Out of scope
Documentation projects (WP-100); editing paths automatically.

## Human steps
None.
