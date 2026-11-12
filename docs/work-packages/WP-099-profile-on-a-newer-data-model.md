# WP-099: A form moves to a newer version of its data model

Status: ready

Tier: strong   ·   Depends on: WP-022, WP-095   ·   Size: M (one commit series)

## Goal
An editor of an editable profile moves it to a newer release of its ontology after a compatibility report (ADR-0025 B5). A reusing
ontology moving to a newer base release is WP-110.

## Read first
`docs/adr/0025-platform-uris-versions-and-upgrades.md` (B5); `backend/core/services/profiles.py`; `backend/core/services/profile_tree.py`;
`backend/core/services/releases.py` (snapshot format); `frontend/src/components/profile-editor/profile-designer.tsx`.

## Tasks
1. First commit (Q80): one helper that tells whether a URI is in a release snapshot by **resource URI** (`UriBuilder`: namespace +
   local id, kept URIs as they are); `ProfileImportService.prepare` (`properties_outside_ontology`) uses it, with a test on a platform
   ontology. Then the `UpgradeCheck` service on the same helper: compares what is used (path steps, root class, target classes) with a
   release snapshot; result: missing (blocks), deprecated (warns), fine. Written so WP-110 can pass reused elements.
2. `ProfileService.use_ontology_release(project, version, revision, dry_run)`: check, then set `ontology_release` (optimistic lock, ADR-0024).
3. API: `PUT /api/projects/{slug}/profile/ontology` with `dry_run` and `revision` (editor+, like `PUT …/profile`).
4. Frontend: "A newer version of the data model is available" in the designer with the report (plain words; class names, not IRIs).
5. `docs/STATUS.md`, `CHANGELOG.md`.

## Acceptance criteria
- With a newer ontology release that still has every used class and property, the move succeeds and the next profile release names it.
- A release that lacks a used property is refused with the field labels that use it.
- Profile releases made before the move still name the old ontology release.
- A profile import of a file built on a platform ontology no longer lists its properties as outside the ontology (Q80).

## Tests required
`UpgradeCheck` (missing, deprecated, fine), service with revision conflict, the Q80 helper (platform and kept URIs), permission test (editor allowed, contributor denied), vitest for the report.

## Out of scope
Documentation projects (WP-100); reusing ontologies (WP-110); editing paths automatically.

## Decisions (human, 2026-11-12)
Q80 fixed here as the first commit; ontology imports split into WP-110; editors and above move a profile.

## Human steps
None.
