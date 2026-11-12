# WP-083: Workflow rules from audit 2026-11

Status: done

Tier: cheap   ·   Depends on: –   ·   Size: S

## Goal
The workflow proposal of the audit (`docs/audit/2026-11/04-agent-workflow.md`, `04-workflow-proposal.patch`) applies, and the roadmap
keeps one batch queue that `make next` checks.

## Tasks
1. Apply `04-workflow-proposal.patch` (AGENTS.md, `_template.md`, `review-checklist.md`, `scripts/wp_status.py`).
2. `wp_status.py`: package files also in `docs/archive/work-packages/`; batch queue (roadmap § Order of the next batches) names no
   finished or unknown package; an open question does not wait only for finished packages; `STATUS.md` ≤ 950 words.
3. Archive: finished package files, finished roadmap rows (`docs/archive/roadmap-2026-11.md`), spikes; backlog ideas and Q60–Q73 to
   `docs/backlog.md`.

## Decisions
Human, 2026-11-13: do the cleanup; apply the patch now (implemented in the same session that prepared it, docs and script only).

## Result
- The ✓ marks of the patch ("checked by `scripts/check_rules.py`, route sweep") were left out: those checks do not exist until WP-084,
  which adds the marks with them.
- Q84 retargeted to WP-108, Q79 to WP-047/WP-110 (the new open-question check flagged both).
