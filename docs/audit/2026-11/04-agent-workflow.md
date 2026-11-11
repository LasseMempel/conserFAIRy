# Audit 2026-11 · Task 4: agent workflow

Read: `AGENTS.md`, `docs/work-packages/_template.md`, `docs/review-checklist.md`, `scripts/wp_status.py`, WP-024 and WP-071 with
their commit series, the pre-push hook and both CI workflows. The concrete changes are in `04-workflow-proposal.patch`
(4 files, +88 −9; **not applied**; `git apply --check` passes on `95a52ff`, and the changed `wp_status.py` runs clean on today's tree).

## What works (keep)
- The always-loaded context is small: `AGENTS.md` 1 114 words, `STATUS.md` 607, ADR index 553. Archives and the changelog stay unread.
- The written code rules hold today without enforcement: no hand-written file over 300 lines, no function over 50, no test file
  over 600, raw SQL only in `graph.py` and `records.py:208`, no hex colour outside the themes, every finished package is in the
  changelog, role checks only in `permissions.py` and the membership service. (Measured for this audit; commands in the patch notes.)
- Decisions with recommendations in the package file (WP-024 D1–D8, WP-071 B1–B5) and the two-phase "sketch, stop, build" of WP-071
  gave the human cheap control points.
- Review findings are fixed with a test that fails on the old code.

## Where sessions spend context they do not need
1. **Size L packages.** WP-024: one commit with 49 files, 1 975 code + 1 248 test lines (`cb2d64e`), after a 397 + 217 line API commit;
   WP-071: one commit with 65 files, 1 932 code lines (`323f39b`). An implementer holds all of it in one context, and the reviewer gets
   a diff that is too large to read with care. Both packages needed a follow-up commit decided after the batch. Seven of 32 packages
   are L. → *Patch:* S or M only (≤ 800 changed lines), split by seam before approval; `wp_status.py` refuses L for open packages.
2. **"Read first" grows with the package.** WP-024 lists 4 ADRs, 5 domain-model sections, a spike document, a prototype directory and
   7 code paths. Directories and whole files are context the session pays for on the first turn. → *Patch:* at most eight entries,
   code as `file` (`Class.method`).
3. **`make test` in the loop.** The backend suite alone runs 2 minutes (842 tests); a session that calls `make test` after each
   step waits and then reads the output again. → *Patch:* one side's suite while working, `make test` once before the status change.
4. **One session for several packages.** The batch rule lets a session continue with the next package while the previous one's
   files and test output still fill the context. → *Patch:* fresh context per package; the package file is the briefing.
5. **Finished history inside package files.** WP-024 is 135 lines, about 40 of them "Result", "Follow-up" and "Review". Nothing reads
   them later, but a session that opens the file as a dependency reads them all. → *Patch:* "Result" is at most ten lines of
   deviations.

## Where specs over- or under-specify
- **Under: seams.** Neither template nor checklist asks who else reads or writes the changed data. Every high finding of task 1
  is of that kind (pin × record write, designer × refetch, draft × lock, validator × RDF writer). → *Patch:* a "Seams" section in the
  template and checks 11–12 in the checklist.
- **Under: the tier.** "`+review`" is a judgment made before the code exists. Run over the whole history, the path rule of the patch
  finds **12 finished packages without a review tier whose commits touched security-sensitive paths** (WP-003, 011, 012, 013, 017,
  018, 021, 022, 024, 025, 026, 027), among them every router. WP-024's review says so itself: "None of the four packages has a
  `review` tier; the human asked for the batch review." → *Patch:* the sensitive areas as paths; `wp_status.py` fails when a package
  without `review` touches them; "a package that changes an endpoint is always `+review`".
- **Under: open review notes.** WP-024 review item 4 describes exactly AUDIT-22 ("coarser conflicts, no data loss … not needed for
  KuR") and stays in a finished file; WP-071's review accepts "the user is not told that the form was not chosen". Nobody will see
  either again. → *Patch:* an open note must become a row in `open-questions.md` or the backlog.
- **Over: tasks that fix the implementation.** WP-024 task 10 dictates the merge algorithm including "each repeating array counts as
  one unit", task 8 the storage key. The implementer followed; the edge the spec did not think of (sections named like value keys)
  went in unnoticed. Prefer acceptance criteria with examples ("two people change different fields of one section: both survive").
- **Over: sections the template lacks but every package has** ("Decisions", "Result", "Review"). → *Patch:* added, with a length limit.

## Rules that could be checked automatically
| Rule (AGENTS.md / checklist) | Today | Proposed check |
|---|---|---|
| Every endpoint: private → 404, no anonymous or viewer writes | per-endpoint tests, written by hand | **Route sweep** generated from the OpenAPI schema (37 operations; written for this audit, 25 lines; found nothing) as `core/tests_permissions_sweep.py` |
| Tier `review` for sensitive areas | human judgment | `wp_status.py` path rule (in the patch; needs git history, so it runs in the pre-push hook, not in the shallow CI checkout) |
| Size limits 300/50/600 lines | reviewer | `scripts/check_rules.py` (`ast` for functions, `wc` for files), part of `make test` |
| Raw SQL only in `GraphService` and pg_trgm helpers | reviewer (and Q45 came from a review) | same script: `connection.cursor`/`.raw(`/`RawSQL` allowed in two files |
| Never edit `fixtures/seeds/` | trust | same script: `git diff --quiet reviewed..HEAD -- fixtures/seeds` |
| No unused dependency | nobody (`pyoxigraph` has been unused since the start) | same script: every name in `pyproject.toml`/`package.json` is imported somewhere (allow-list for plugins) |
| CHANGELOG entry per package, valid tier, no size L | reviewer | `wp_status.py` (in the patch) |
| `STATUS.md` ≤ one page (~900 words) | reviewer | `wp_status.py`: word count |
| Two reports agree (validator vs. SHACL) | nobody | the matrix in `core/tests_audit.py`; extend per new construct (checklist 12) |
| Bundle size (Vite warns: 990 kB, guideline 500 kB) | a warning nobody reads | budget in `frontend/scripts/test.sh` after the build (see task 5) |
| de/en key parity, no hardcoded UI text, no `fetch(` outside `src/api/`, contrast per theme | already automatic | – |
| Server messages reach the UI untranslated (W-3) | not covered by the ESLint rule | test: every `ServiceError` message class has a code that `i18n/*.json` knows |

## Model per tier (recommendation)
| Work | Model | Why |
|---|---|---|
| **Prepare** a batch (write packages, list decisions) | strongest available (Fable 5.2 / Opus 5.5) | The spec is where seams are thought of or missed; this is the cheapest place for the expensive model: little output, large effect. |
| `cheap` packages (spec names every file; UI wording, list pages, a filter, docs) | Haiku 5.5, or Sonnet 5.5 when the package has more than ~5 files | Mechanical; the automatic checks catch slips. |
| `strong` packages (design across files: services, renderer, importers, merge logic) | Sonnet 5.5; Opus 5.5 when the package changes a locking, validation or export path | These paths produced the high findings; an M-sized package fits either context. |
| `+review` implementation | as `strong` | – |
| **Review** of a batch | one class above the implementer, never the same session (Opus 5.5 for Sonnet work, Fable 5.2 for Opus work) | A reviewer of the same class tends to accept the same assumptions; WP-024's reviewer saw AUDIT-22 and waved it through. |
| **Seam audit** (this document's kind), before deployments and every third batch | strongest available, fresh session, with permission to run experiments | Needs the whole codebase in view and many small experiments; diff reviews cannot find these. |
| Fixing audit findings with a reproducing test | Sonnet 5.5 | The xfail test is the spec. |

The tier names stay; only the mapping moves into the template comment (in the patch) so it is read where the tier is chosen.

## The patch at a glance
- `AGENTS.md`: size cap and split rule; fresh context per package and narrow test runs; open review notes become rows; periodic
  seam audit; ✓ marks for automated rules; sensitive areas as paths.
- `docs/work-packages/_template.md`: tier and size definitions; "Read first" limit; new sections "Seams", "Decisions", "Result",
  "Review".
- `docs/review-checklist.md`: generated files out of the review diff; skip automated checks; check 11 (seams, concurrency, cached
  state) and 12 (two reports, one truth); open findings become rows.
- `scripts/wp_status.py` (+40 lines): tier syntax, no size L for open packages, changelog entry for finished ones, tier vs. touched
  paths since the tag `reviewed`.
Not in the patch (new files, each a small package): `scripts/check_rules.py`, `core/tests_permissions_sweep.py`, the bundle budget.
