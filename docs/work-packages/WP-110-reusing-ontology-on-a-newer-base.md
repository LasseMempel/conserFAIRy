# WP-110: A reusing ontology moves to a newer release of what it builds on

Status: draft

Tier: strong   ·   Depends on: WP-099   ·   Size: M (one commit series)

## Goal
The owner or an editor of a reusing ontology moves one `imports` entry to a newer release of the imported project after a compatibility
report; the stored copies of reused elements are updated from that release (ADR-0025 B5; split from WP-099, 2026-11-12).

## Read first
`docs/adr/0025-platform-uris-versions-and-upgrades.md` (B5, B7); `docs/adr/0020-import-modes-and-namespaces.md`;
`backend/core/services/importers/ontology.py` (`_reference_platform_elements`); `backend/core/services/releases.py`; the
`UpgradeCheck` service from WP-099.

## Tasks
1. `UpgradeCheck` for reused elements (same helper by resource URI as WP-099): missing (blocks), deprecated (warns), fine.
2. Service: check, then replace the `imports` release and update the reused copies from the new snapshot in one transaction (project
   lock, ADR-0024); own elements that extend reused ones are checked against the new release.
3. API `PUT /api/projects/{slug}/imports/{project}` with `dry_run` (editor+), permission test.
4. Frontend: "A newer version is available" on the ontology's imports, report in plain words.
5. `docs/STATUS.md`, `CHANGELOG.md`.

## Open for the next batch
- Own elements that extend a reused element which is deprecated in the new release: warn only, or block?
- Reused elements no longer in the new release: block (B5) or offer removal in the same step (B7)?

## Out of scope
Profiles (WP-099); vocabularies (B6).

## Human steps
None.
