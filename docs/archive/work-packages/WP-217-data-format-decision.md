# WP-217: Decide the data format (Q168) from the three spikes

Status: done   <!-- ready set by the human 2026-11-25 ("ready"); Q168 awaits the human -->

Tier: strong   ·   Depends on: WP-214, WP-215, WP-216   ·   Size: S (one agent session, docs only)

## Goal
One decision the human can take: keep today's own JSON, adopt a format for every resource kind (fixed-form JSON-LD, WP-214, or
LinkML, WP-215), or change only the form builder (SHACL renderer or ShEx, WP-216); per kind where they differ. Production data
stays JSON in PostgreSQL either way (ADR-0001).

## Read first
`docs/archive/spikes/wp-214.md`, `wp-215.md`, `wp-216.md`; `docs/adr/README.md`; `docs/open-questions.md` Q167, Q168;
`docs/roadmap.md` § Order of the next batches.

## Scorecard
Every spike report fills this table per resource kind it covers (records, profiles, vocabularies, ontologies), with numbers where
there are any:
1. **Agreement:** does the data, read as RDF, equal today's export (isomorphic, or each difference named)?
2. **One check:** can the stored-issue check and the SHACL report become one, or do they stay two? The WP-076 cases (gYear, empty
   values, step classes, number options, inverse literal) and Q167.
3. **Alignment rules:** where the rules tying forms to the data model live (Python, shapes as data, the tool), with coded errors
   (ADR-0027) and plain messages kept or lost.
4. **Form designer:** what the person edits; coverage of nesting modes, multi-step and inverse paths, step classes, options,
   vocabulary defaults, de/en labels.
5. **Code:** estimated lines removed and added per module.
6. **Dependencies:** new packages, size, licence, maintenance; ADR-0018 (nothing fetched).
7. **Speed:** one record (check + RDF) and an export of 1000 records.
8. **Frontend:** API types in the generated client, bundle size, CSP and theming.
9. **Change cost:** stored data, fixtures and seeds that change (dev databases are reset, no migration of old data).
10. **Risks** left open.

## Tasks
1. Merge the three scorecards into one comparison (`docs/archive/spikes/data-format.md`).
2. Recommend per kind, with reasons; answer whether a form-only change or one format for every kind serves the app better.
3. If anything is adopted: an ADR (Status: proposed), the split into packages (S/M each, by seam), and a proposal for the batch
   order; packages already queued that the decision reshapes are named (e.g. 206/211, line 8 form designer, 213).
4. Q168 moves to decided once the human decides; the spike scripts go (WP-214 D2) or stay for the first follow-up.

## Acceptance criteria
The decision list is decidable without opening the spike reports (AGENTS.md § Prepare).

## Tests required
None (docs only).

## Out of scope
Implementing anything.

## Decisions
None before the reports.

## Human steps
Decide Q168.

## Result
Comparison: `docs/archive/spikes/data-format.md`. Recommendation: keep today's own JSON for every kind and today's form renderer;
nothing adopted, so no ADR. The shared findings (Q167, number options Q170, nested warnings Q169) are faults of our SHACL writer and
are proposed as tasks of WP-213. Spike code (`backend/spikes/`, the `spike` group, branch `spike/wp-216`) is removed after Q168 is decided.

## Review
