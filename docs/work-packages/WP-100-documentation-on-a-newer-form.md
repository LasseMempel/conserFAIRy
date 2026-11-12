# WP-100: A documentation project moves to a newer form version where paths stayed the same

Status: draft

Tier: strong   ·   Depends on: WP-024, WP-075   ·   Size: S (one commit series)

## Goal
Re-pinning to a newer form release reports which records fit (equal paths keep their keys) and which do not, with the fields
concerned, before anything changes (ADR-0025 B5; first answer to Q43).

## Read first
`docs/adr/0025-platform-uris-versions-and-upgrades.md` (B5); `backend/core/services/records.py` (`revalidate`);
`backend/core/services/profiles.py` (`pin`); `frontend/src/components/records/pin-profile.tsx`.

## Tasks
1. `pin(..., dry_run=True)` returns the report: records that fit, records that do not with the keys that are no longer in the form
   (by field label of the old release), new required fields.
2. Frontend: "Choose newer form version" shows the report first; confirm only when every record fits.
3. `docs/STATUS.md`, `CHANGELOG.md`.

## Acceptance criteria
- A newer form release that only adds a field reports all records as fitting and the pin succeeds.
- One that removes a used field lists the records and the field; nothing changes.

## Tests required
Service dry run (fits, does not fit, new required field), API (owner allowed, others denied), vitest for the report.

## Out of scope
Mapping changed paths and the guided mapping screen (Q43, later).

## Human steps
None.
