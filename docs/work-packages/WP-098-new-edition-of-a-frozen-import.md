# WP-098: A newer edition of an imported file becomes a new release of the same project

Status: draft

Tier: strong+review   ·   Depends on: WP-014, WP-015, WP-095   ·   Size: M (one commit series)

## Goal
The owner of a frozen vocabulary or ontology uploads its newer edition and gets a new release of the same project after a dry-run report
of what is added, changed and removed; nobody needs a second project for a new version (ADR-0025 B5; Q51 "later").

## Read first
`docs/adr/0025-platform-uris-versions-and-upgrades.md` (B5); `docs/adr/0004-*.md` (releases, deprecation); `docs/adr/0020-*.md`;
`backend/core/services/importers/base.py`; `backend/core/services/releases.py`; `frontend/src/components/imports/import-flow.tsx`.

## Tasks
1. `ProjectImportService.run_edition(project, content, filename, dry_run)`: same parser and mapper; the file's scheme/ontology URI must
   equal the project's; its version must be new.
2. Diff against the latest release: added, changed (data differs), removed. Removed entries become deprecated ("not in edition X"),
   never deleted. One transaction, bulk writes; the new release is created at the end.
3. API `POST /api/projects/{slug}/import/edition` (owner only, frozen projects only, B5 detail); report with counts and samples.
4. Frontend: "Upload newer edition" in the project's versions tab, the dry-run step of `ImportFlow` reused, plain summary (ADR-0023).
5. `docs/STATUS.md`, `CHANGELOG.md`.

## Acceptance criteria
- The thesaurus seed with three concepts changed, one added and one removed gives a report with exactly those, and after the import a
  release 2 in which the removed concept is deprecated.
- A file with another scheme URI or the same version is refused; a non-owner gets 403/404 as for other owner actions.

## Tests required
Diff service (added, changed, removed, unchanged), refusals, permission test (allowed and denied), one test on the full seed (time
budget), vitest for the edition step.

## Out of scope
Continued projects; editions of profiles; automatic upgrades of projects that use this vocabulary or ontology (B5: opt-in).

## Review focus
Same parser safety as the import (ADR-0018); nothing published is deleted; the report names no unreadable project.

## Human steps
None (B5 detail decided: frozen only).
