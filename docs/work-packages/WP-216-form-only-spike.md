# WP-216: Spike — form-only approaches: SHACL form renderers and ShEx

Status: done   <!-- ready set by the human 2026-11-25 ("ready") -->

Tier: strong   ·   Depends on: -   ·   Size: M (time-boxed: 3 agent sessions)

## Goal
Measured answer for WP-217: is an approach that changes only the form builder and record forms better than a format for every
resource kind (WP-214, WP-215)? Two candidates: (1) an existing **SHACL form renderer** draws the record form straight from the
profile's shapes; (2) **ShEx** (Shape Expressions) as the form and record model instead of our profile JSON plus SHACL.
Vocabularies and ontologies stay as they are in both.

## Read first
`docs/work-packages/WP-217-data-format-decision.md` § Scorecard; `docs/adr/README.md` (rows 0001, 0010, 0017, 0018, 0023, 0028);
`docs/open-questions.md` Q167, Q168; STATUS § Frontend (record pages, form designer, CSP line under Repo);
`backend/core/services/exporters/shacl.py` (module docstring); `frontend/src/components/records/` (the record form's entry file only).

## Seams
- Nothing on `master` changes but the report: frontend experiments on branch `spike/wp-216` (a separate page outside the router,
  no change to `src/`), backend scripts in `backend/spikes/forms/`. New npm or Python packages only on that branch, named in the
  report.
- Inputs: `kur-shapes.ttl`, the KuR profile and the example records; never edited. ADR-0018: nothing is fetched at runtime.

## Tasks
1. **SHACL form renderer:** render the KuR shapes with `@ulb-darmstadt/shacl-form` (and look at DASH / the W3C SHACL 1.2 UI draft
   for the vocabulary it reads). Measure: which of our fields, widgets, nesting modes, vocabulary pickers, "pick existing" links and
   de/en labels it shows; what it produces (RDF in the browser) and how that would become a stored record; theming with our tokens,
   i18n, ADR-0023 plain words, accessibility, bundle size, CSP (`'unsafe-eval'`, WP-109).
2. **ShEx:** generate ShEx from the KuR profile (or from `kur-shapes.ttl`); validate the example records with PyShEx (and shex.js);
   compare results with pyshacl and `RecordValidator` on the WP-076 cases; check a ShEx form generator if one is maintained.
3. **What stays:** for each candidate, which of our code would go (`ProfileSchemaBuilder`, the record form, the form designer parts)
   and which would stay or grow (the designer still writes shapes; records still stored as JSON, so a mapping remains).
4. **Report** in `docs/archive/spikes/wp-216.md`: the WP-217 scorecard filled in, per candidate *adopt / not / later* with reasons.

## Acceptance criteria
- The report answers per candidate: what of today's record form it covers (a list against our widgets and nesting modes), what
  mapping to stored JSON remains, dependency size and maintenance, and whether the CSP and theming rules can hold.

## Tests required
None on `master` (the branch may keep its own).

## Out of scope
Changing app code, API or stored data; replacing the vocabulary and ontology editors.

## Decisions
- D1 **Renderer to try (human 2026-11-25: (a)).** (a) `@ulb-darmstadt/shacl-form` only; (b) also a DASH-based renderer. **Recommendation: (a)**: the only
  one that is an embeddable web component; DASH is read as the vocabulary, not run.

## Human steps
None until WP-217.

## Result
Report: `docs/archive/spikes/wp-216.md` (1 of 3 sessions). Both candidates **not**:
- **shacl-form 4.0.1:** ignores all 19 inverse paths (linked lists, back references). In edit mode it shows concepts and linked
  records as raw IRIs and names as blank-node ids. It has no bindings, obligation levels, drill-down or `sameAs`. A round trip
  of the 26 records loses 79 types, 28 names and 12 inverse triples (1 of 26 isomorphic). It adds 412 npm packages, 175 KB gz
  (+47 % on the main chunk) and a third validator. It runs without `'unsafe-eval'` but needs `img-src data:`.
- **ShEx** (converted from today's shapes): the same verdicts as pyshacl and the same WP-076/Q167 errors. No severities, codes
  or form vocabulary; no maintained form generator. PyShEx 2.8 s per record; shex.js 1 ms.
- **Kept:** the profile's SHACL alone is enough for a third-party form (ADR-0019 holds); new Q169 (severity of `sh:node`).

Code only on branch `spike/wp-216` (frontend page, `backend/spikes/forms/`); delete it when Q168 is decided.

## Review
