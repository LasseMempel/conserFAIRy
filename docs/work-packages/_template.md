# WP-xxx: Title

Status: draft   <!-- draft | ready | review | done. ready only on the human's instruction (AGENTS.md § Batch cycle). Agent sets review (review tier) or done. -->

Tier: cheap | strong | strong+review   ·   Depends on: WP-…   ·   Size: S | M (one commit series)
<!-- Tier: cheap = spec names every file, no design choice left. strong = design across files or tricky logic. +review = the diff will touch a
     path of AGENTS.md § Security-sensitive areas (any endpoint change). Size: S ≤ 300, M ≤ 800 changed hand-written lines incl. tests;
     larger → split before approval. -->

## Goal
One or two sentences: what exists afterwards that does not exist now.

## Read first
Only what this package needs, as sections: `docs/domain-model.md § …`, `docs/adr/00xx-*.md`, code paths.
Do not list whole documents when a section is enough. At most eight entries; code as `file` (`Class.method`), not as directories.
If more is needed, the package is too big or a decision is missing.

## Seams
Who else reads or writes what this package changes, outside the files under "Tasks": other services, exporters, validators, the
frontend cache, a second user at the same time. One line each with the test that covers it, or "none" with the reason.
(The seam bugs of audit 2026-11 were all of this kind: pin × record write, form designer × refetch, draft × optimistic lock.)

## Tasks
Numbered, concrete, in order. Name files/modules to create or change.

## Acceptance criteria
Observable checks. Each one maps to a test or a command whose result can be verified.

## Tests required
Which tests must exist (incl. permission tests for endpoints: allowed and denied).

## Out of scope
What the agent must not do in this package.

## Review focus
Only for `review` tier: what the reviewer must look at beyond `docs/review-checklist.md`.

## Decisions
Questions for the human with a recommendation each (D1, D2, …); after approval the answer, dated. Empty when nothing is open.

## Human steps
Anything only the human can do (credentials, files to place, decisions).

## Result
Written by the implementer: only what differs from the tasks (deviations, things removed, new dependencies), at most ten lines.
What was built is in the diff and the CHANGELOG.

## Review
Only for `review` tier: date, reviewer, findings with file:line, verdict (`docs/review-checklist.md` § Result).
