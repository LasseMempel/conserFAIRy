# Audit 2026-11

Audit of the whole app at `95a52ff` (not a batch; nothing was fixed). One file per task:
`01-cross-cutting-correctness.md`, `02-security.md`, `03-new-user-walkthrough.md` (+ `screenshots/`), `04-agent-workflow.md`
(+ `04-workflow-proposal.patch`, not applied), `05-duplication-and-bloat.md`.
Reproducing tests: `backend/core/tests_audit.py` (20 strict xfail, 1 regression test) and `frontend/src/test/audit.test.tsx` (3 `it.fails`).

**Summary.** Permissions, CSRF, parsers and output encoding hold on every route. The defects are at seams between packages:
the in-app SHACL report disagrees with the validator and with the exported file, two optimistic locks can be bypassed from the
browser, a re-pin can race a record write, and links between projects of different owners block deletion. A new conservator can
document a record without help, but gets stuck changing a form and importing. The workflow rules are followed but unenforced;
12 finished packages touched security-sensitive paths without a review tier.

## Top 10 findings
| # | ID | Severity | Finding |
|---|---|---|---|
| 1 | AUDIT-20 | high | Form designer overwrites a colleague's save after a refetch (revision moves, edited copy does not) |
| 2 | AUDIT-8 / S-1 | high | A stranger's link makes a project undeletable (HTTP 500) and leaks ids of a private project |
| 3 | AUDIT-1 | high | Completeness check calls every decimal number a violation; the exported file conforms |
| 4 | AUDIT-21 | high | Restoring a browser draft silently reverts what others saved since |
| 5 | AUDIT-5 | high | Record write racing a re-pin is validated against the old form and blocks later pins |
| 6 | AUDIT-3 | high | Values at steps with a class never satisfy the shapes (filled mandatory field reported missing) |
| 7 | W-1/W-2 | high | Form designer cannot add a field and never says how a changed form reaches the records |
| 8 | W-3 | high | Import errors reach the UI as raw English server text with IRIs (ADR-0023, i18n) |
| 9 | S-2/S-3 | medium | Unbounded server work: 50 MB imports in the request, anonymous full SHACL runs |
| 10 | AUDIT-7 | medium | Resources API writes non-records into documentation projects and blocks pins |

## Where each finding went (2026-11-11)
The rows live in `docs/roadmap.md` § Audit 2026-11 follow-ups; this table is the index from finding to row.

| Finding | Goes to |
|---|---|
| AUDIT-5, 6, 7 | WP-075 (ready) |
| AUDIT-8 / S-1 | WP-072 (ready) |
| AUDIT-20, 21, 22, 23, 24 | WP-074 (ready), ADR-0024 |
| AUDIT-1, 2, 3, 4, 12, 13, 16, 25 | WP-076, Q56 |
| AUDIT-9, 10, 11 / S-8, S-12 | WP-077 |
| AUDIT-14, 26 | WP-079, Q54 |
| Q-A (frozen import cannot be deleted) | WP-082, Q53 |
| S-2, S-3, S-7 | WP-080, Q58 |
| S-4, S-6, S-11 | WP-081 |
| S-5 | = AUDIT-7, WP-075 |
| S-9, S-10 | Q59 (note in ADR-0019, no package) |
| W-1 | WP-094, Q55 |
| W-2, W-5, W-12, W-14, A-5 | WP-088 |
| W-3, W-4, W-13 | WP-078 (ADR-0025 to draft) |
| W-6 | WP-091 |
| W-7, W-8, W-16, W-17 | WP-087 |
| W-9, W-10, W-15 | WP-089 |
| W-11 | WP-090 |
| A-1, A-2, A-3, A-4 | WP-092 |
| Task 4 patch and model table | WP-083 |
| Task 4 automatic checks; task 5 #4; `pyoxigraph` | WP-084 |
| Task 5 #1, #5 | WP-076 |
| Task 5 #2 | WP-088 |
| Task 5 #3 | WP-086 |
| Bundle size | WP-085 |
| Guided example / tutorial (task 3 idea 9) | roadmap backlog (already there) |
| Known gaps: record references, binding overrides | WP-042, WP-064 (existing rows) |
| No action: `staleCurrent`/`staleProfile`, thin importer subclasses, `_lang_map` | judged not worth a refactor (05) |

## Not covered by this audit
Dependency vulnerability scan; ORCID login flow and Django admin (read, not tested); OWL importer with hostile input (few cases);
concurrency with two real connections; accessibility with axe or a screen reader; the English walkthrough beyond a spot check.
These are WP-093.
