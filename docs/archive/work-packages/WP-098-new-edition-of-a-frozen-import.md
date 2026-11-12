# WP-098: A newer edition of an imported file becomes a new release of the same project

Status: done

Tier: strong+review   ·   Depends on: WP-014, WP-015, WP-095   ·   Size: M (one commit series)

## Goal
The owner of a frozen vocabulary or ontology uploads its newer edition and gets a new release of the same project after a dry-run report
of what is added, changed and removed; nobody needs a second project for a new version (ADR-0025 B5; Q51 "later").

## Read first
`docs/adr/0025-platform-uris-versions-and-upgrades.md` (B5); `docs/adr/0004-*.md` (releases, deprecation); `docs/adr/0020-*.md`;
`backend/core/services/importers/base.py`; `backend/core/services/releases.py`; `frontend/src/components/imports/import-flow.tsx`.

## Tasks
1. `ProjectImportService.run_edition(project, content, filename, version, dry_run)`: same parser and mapper; the file's scheme/ontology
   URI must equal the project's; its version must be new. A file without `owl:versionInfo` needs `version` from the upload (prefilled
   from the file when it has one; decision 3).
2. Diff against the latest release: added, changed (data differs), removed. Removed entries become deprecated without a note (the
   domain model stores no reason; the report and the release diff show it), never deleted; a deprecated entry that is back in the
   edition becomes active again. Title, description, license and publisher come from the edition; a new provenance entry is appended;
   `import_report` is replaced. One transaction, bulk writes; the new release is created at the end.
3. API `POST /api/projects/{slug}/import/edition` (owner only, frozen projects only, B5 detail); report with counts and samples.
4. Frontend: "Upload newer edition" in the project's versions tab, the dry-run step of `ImportFlow` reused, plain summary (ADR-0023).
5. `docs/STATUS.md`, `CHANGELOG.md`.

## Acceptance criteria
- The thesaurus seed with three concepts changed, one added and one removed gives a report with exactly those, and after the import a
  release 2 in which the removed concept is deprecated.
- A concept deprecated by an earlier edition and present again is active in the new release.
- A file with another scheme URI or the same version is refused; a non-owner gets 403/404 as for other owner actions.

## Tests required
Diff service (added, changed, removed, unchanged), refusals, permission test (allowed and denied), one test on the full seed (time
budget), vitest for the edition step.

## Out of scope
Continued projects; editions of profiles; automatic upgrades of projects that use this vocabulary or ontology (B5: opt-in).

## Review focus
Same parser safety as the import (ADR-0018); nothing published is deleted; the report names no unreadable project.

## Decisions (human, 2026-11-12)
1. Removed entries are deprecated without a note. 2. A removed entry that returns is reactivated. 3. A file without a version asks for
one in the upload. 4. Project metadata from the edition, provenance appended, `import_report` replaced. 5. Owner only.

## Human steps
None (B5 detail decided: frozen only).

## Review
2026-11-12, Claude Opus 5.5 (fresh session), diff `reviewed..HEAD` limited to WP-098 (b6bd274); `make test` passes.

1. **Revision not bumped (fixed).** `EditionWriter` (`backend/core/services/editions.py`) wrote resources and links in bulk but never
   increased `Project.revision`, so `GET …/resources/tree` (`backend/core/api/resources.py:87`, ETag from the revision, ADR-0015) kept
   answering 304 to clients that had cached the earlier edition. Fix: bump the revision after the links are written
   (`editions.py:89`); test `TestDiff::test_an_edition_bumps_the_revision` (fails on the old code; a dry run leaves the revision alone).
2. Checked without findings: same `RdfReader` (size limit before reading, no network, `no_network` fixture); nothing is deleted
   (missing entries → deprecated, older release snapshots unchanged, tested); owner only via `ProjectService.get` + `can_manage`
   (401/404/403/403/200 tested); scheme refusal names only the project's own URI; `owl:imports` resolve only to visible projects;
   report keys and UI strings in de + en, technical report behind `TechnicalDetails`, no-technical-text test; one primary button on
   the versions tab (publish and edition are exclusive); file sizes within limits; no new dependency.

Verdict: **pass**.
