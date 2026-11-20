# Review checklist

Batch review of all packages in `Status: review` (`make next` lists them). The reviewer is a stronger model or a human, in a **fresh session**.
Do a batch at least before any deployment and before starting a package that changes reviewed security code. No pull request.

## Context for the reviewer (keep it small)
Read only: this file, the work package, `docs/adr/README.md`, ADRs the package lists, and the diff:
`git diff reviewed..HEAD -- . ':!frontend/src/api' ':!frontend/openapi' ':!frontend/src/test/fixtures' ':!*/migrations/*' ':!package-lock.json' ':!uv.lock'`.
Do not read the whole codebase; open a file only to check a specific finding or a seam (check 11).

## Checks
1. **Scope:** every task done; nothing outside the package (extra features, refactors of unrelated files, new dependencies not named in the summary).
2. **Acceptance criteria:** each one has a test or a reproducible command; `make tested` confirms the batch-end run covers this code
   (run `make test` only if it does not, and after your own fixes).
3. **Domain model:** no entity or field outside `docs/domain-model.md`; field types follow § Field type conventions.
4. **Permissions:** every new endpoint has allowed and denied tests for the relevant roles; private projects answer 404 to non-members;
   all checks go through `core/permissions.py`.
5. **Input/output (ADR-0018):** length limits and URI checks on input; no `dangerouslySetInnerHTML`, no raw SQL outside `GraphService`,
   no string-built Turtle/SPARQL/JSON; CSV cells escaped.
6. **Parsers/uploads:** size limit, no network access (`owl:imports`, JSON-LD contexts, XML entities), errors do not leak stack traces.
7. **Settings/security:** production security block unchanged; no secrets, hosts or tokens in code, tests or fixtures.
8. **Code rules:** no duplicates/`_v2`, services in classes, size limits, no dead code, i18n for UI strings. Tests: every deleted or
   rewritten test is named in the summary with a reason that holds (replaced behaviour, not "it failed"); no production code that
   only tests use; no test bent to pass (assertion loosened, case dropped) without that reason.
9. **UI text (ADR-0023):** new strings follow `docs/design/ui-glossary.md` (de + en); tier-1 screens show no web addresses,
   CURIEs or CRM codes in the default view and have the no-technical-text test; at most one primary button per page.
10. **Docs:** `docs/STATUS.md` updated (the changed area's line replaced, not appended to), `CHANGELOG.md` entry, open questions added where the agent guessed.
11. **Seams:** for every service method or stored shape the diff changes, grep its other readers and writers (`rg "<name>"`), open
    them, and state in the review which ones you looked at. Ask of each write path: what if a second request changes the same row,
    the pin, or the revision between read and write (lock or compared revision)? Ask of each cached value in the frontend (query
    data, component state, `localStorage`): what makes it stale, and is the version it was based on sent back with the write?
12. **Two reports, one truth:** when the diff touches `ProfileTree`, the schema builder, `RecordValidator`, the RDF writer or the
    SHACL writer, add the new construct to the matrix in `core/tests_audit.py` (same record: stored issues vs. SHACL results).
13. **Special cases:** does the diff add a per-kind rule, flag or code path next to similar ones for other kinds (about three or
    more)? Then name it as a finding with a proposed general rule (AGENTS.md § Engineering rules); do not refactor it in the review.

## Result
Write findings into the package file under `## Review` (date, reviewer, findings with file:line, verdict).
A finding that is left open (accepted, deferred, "note") is copied as a row to `docs/open-questions.md` or the roadmap backlog in the
same session, with the package id; the review names that row.
Verdict `pass` → set `Status: done`. Verdict `changes`:
- **Small findings** (local fix, a few lines per finding): the reviewer fixes them in the same session, each with a test that fails on the
  old code, notes the fix under the finding, and sets `pass`. No separate re-review.
- **Larger findings** (design change, new behaviour, many files): keep `Status: review`; the implementer fixes and the review is repeated on the
  fix diff only.
When every package of the batch passed: remove the batch's line from `docs/roadmap.md` § Order of the next batches, commit, then
`git tag -f reviewed HEAD` (the next batch starts there).
