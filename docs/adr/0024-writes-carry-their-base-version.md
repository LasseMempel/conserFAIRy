# ADR-0024: Writes carry the version they are based on

Status: proposed (2026-11-11; from audit 2026-11, findings AUDIT-5, 20, 21, 23). Needs the human's approval (A1–A4).

## Context
The app has three optimistic locks: records (`updated_at`, WP-024), profiles (`Project.revision`, WP-022) and the ETag of read
models (ADR-0015). Each was built and reviewed inside its package and each works when tested alone. The audit found that all three
can be bypassed at a seam: the form designer reads the revision from a query that refetches while the edited copy stays old; a
browser draft is restored on top of a newer record and saved with the newer `updated_at`; a record write validates against the
pinned form it read before a concurrent re-pin. In every case the version number and the data it describes travelled apart.

## Decision
- **A1 One unit.** Whoever holds an editable copy of server data (component state, a browser draft, a service instance) holds the
  version it was read at **in the same object**, and sends that version with the write. A version is never re-read from a cache,
  a query or another request at save time.
- **A2 Newer data arriving.** When the client learns of a newer version while a copy is open: a clean copy is replaced (with a short
  notice); a changed copy is kept with its old version, so the next save is refused (409) and the existing conflict handling runs
  (three-way merge for records, reload-or-keep dialog for profiles).
- **A3 Stored copies.** A copy that outlives the page (browser draft) stores its base data and base version; restoring it is a
  merge of base, copy and current, never a replacement.
- **A4 Server side.** A write that depends on a second row (a record on the project's pinned form; a pin on the project's records)
  locks that row first (`select_for_update` on the `Project`) and reads the dependency after the lock. Service instances do not
  trust relations loaded before their transaction.

## Why / options
- *Keep per-package locks as they are and fix the three bugs:* cheapest, but the fourth seam will look the same; reviewers had no
  rule to check against.
- *Server-side merge or real-time co-editing:* out of proportion (backlog: "real-time co-editing, not planned").
- *This rule:* small, checkable in review ("where is the version stored, next to what?"), and it matches what the record editor
  already does correctly (`base` holds data and `updatedAt` together).

## Consequences
- WP-074 (browser) and WP-075 (services) apply the rule; their acceptance tests are the strict-xfail tests of the audit.
- `docs/review-checklist.md` gets a check for it (proposal `docs/audit/2026-11/04-workflow-proposal.patch`, check 11).
- New editors (vocabulary editing, WP-032 ff.) follow A1–A3 from the start.
- No new entity or field; the browser draft format gains `base` (not part of the domain model).
