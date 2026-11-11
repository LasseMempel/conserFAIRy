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

## Proposed roadmap rows (for approval)
| Title | Tier | Depends |
|---|---|---|
| Stale-state fixes in the browser: designer revision, draft base and merge, merge units from the schema, schema refresh after re-pin (AUDIT-20, 21, 22, 23, 24) | strong+review | 022, 024 |
| Record writes and pin under one lock; record type follows the pin; resources API refuses documentation projects (AUDIT-5, 6, 7) | strong+review | 024 |
| RDF writer and SHACL report agree with the validator: typed literals, step classes, empty values, severities, inverse literals (AUDIT-1, 2, 3, 4, 12, 13, 16, 25; refactor #1) | strong+review | 025 |
| Extend WP-072 by the delete path and the 409 leak (AUDIT-8) | strong+review | – |
| Importer hardening: readable 422 for parser edge cases, IRI root class, error codes with i18n texts (AUDIT-9, 10, 11; W-3, W-4, W-13) | strong+review | 014, 016 |
| Server limits: upload size and timeout, cached and throttled exports, pagination maximum, fail-closed secret key, CSP (S-2, S-3, S-4, S-6, S-7) | strong+review | – |
| Welcome area, next-step hints, copy dialog like create dialog (W-2, W-5, W-7, W-8) | cheap | – |
| Form help texts, date entry, one wording for hints and check, same chapters in form and designer (W-6, W-9, W-10, W-11) | strong | SHACL row above |
| Accessibility pass (A-1 to A-5) | cheap | – |
| Workflow automation: apply the patch, `scripts/check_rules.py`, route sweep test, bundle budget and route-level lazy loading, remove `pyoxigraph`, shared fixtures | cheap | – |

Open questions for `docs/open-questions.md`: delete a wrongly imported frozen project (Q-A); may owners change title and license of a
frozen project (AUDIT-26); adding fields in the form designer (W-1); visibility of a pinned private form and of a private ontology
behind a derived profile (S-9, S-10).
