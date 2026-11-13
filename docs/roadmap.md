# Roadmap

Open rows only. The MVP chain (import vocabulary → ontology → profile → records → export with SHACL report) is done (2026-11-10).
Finished rows live in `docs/archive/roadmap-*.md`, finished package files in `docs/archive/work-packages/`, ideas without a row in
`docs/backlog.md` (not read by default).

Targets: prototype with native vocabulary editing by May 2027; final delivery end of 2027.

**Delegation.** A package is delegable only if its file in `docs/work-packages/` has `Status: ready` and its dependencies are `review`
or `done` (`make next`). Rows without a file are outlines. `ready` is set by the human, or by an agent the human told to (AGENTS.md § Batch cycle). Dependencies are listed here **and** in the package file;
`make next` fails if they differ.

**Tier** = model class. `cheap` = clear spec, local change. `strong` = multi-file design or tricky logic.
`review` = after implementation, a stronger model or a human runs `docs/review-checklist.md` before `done`.

## Order of the next batches (human, 2026-11-12)
The only place the order is written. Every Prepare starts here with the first line; when a batch is done, its line goes
(`make next` fails while the queue names a finished package). Editing comes before audit C/D and organisations.
1. **B′ (before go-live):** 077, 078, 080, 113, 108 (108 with a draft note until the data protection officer approves).
2. **Editing 1:** 111, 040, 094, 112.
3. **Editing 2:** 033, 054, 053, 032 (032 needs Q38).
4. Then 076, the rest of audit B–D, organisations (101, 102), 110, Phase 3.

## Editing (human, 2026-11-12)
Vocabularies, ontologies and forms become editable. Paths: vocabularies in the detail view, tree (hierarchy) and table;
ontologies in the detail view and a graph view (drag and drop); forms in the form designer, incl. starting a new one.
One edit form generated from the property registry (ADR-0012, ADR-0016) serves concepts, classes and properties.

| WP | Title | Tier | Depends |
|---|---|---|---|
| 111 | Edit in the detail view: one form from the property registry for concepts, classes and properties of editable projects (create, edit, change parent, deprecate with replacement, delete while unreleased); writes carry the resource's base version (ADR-0024; `PUT …/resources/item` has no lock yet); absorbs 035 and 037; Q81, Q82 decided before approval | strong+review | 021, 078 |
| 112 | Start a new form: choose the data model release and what is documented, title and license, then straight into the form designer (an empty profile project gets its `Profile` row) | strong+review | 022, 094 |

## Audit 2026-11 follow-ups
Every finding of `docs/audit/2026-11/` is one of these rows, an open question, or listed as "no action" in the audit README
(§ Where each finding went). A package cites the audit sections it needs; nobody reads the audit as a whole. A finding with a
reproducing test is fixed when its `AUDIT-n` marker (`core/tests_audit.py`, `src/test/audit.test.tsx`) is removed and the test passes.

| WP | Title | Tier | Depends |
|---|---|---|---|
| 076 | RDF writer and SHACL report agree with the validator: literals typed by lexical form (decimal, integer, gYear, langString), values typed with their step class, empty values skipped, mandatory field with inner steps needs its own value, inverse step with a literal refused, numeric options normalised, severity of value problems in optional fields; one module of pure value helpers for validator and writer (audit 01 § AUDIT-1, 2, 3, 4, 12, 13, 16, 25; 05 #1, #5; Q56, amends ADR-0010) | strong+review | 025 |
| 077 | Importer hardening: readable 422 for deeply nested JSON-LD and recursive `sh:in` lists, root class must be an IRI, bidirectional and zero-width characters in labels (audit 01 § AUDIT-9, 10, 11; 02 § S-12) | strong+review | 014, 016 |
| 078 | Error codes, part 1: services return code + parameters, the UI translates (de + en), raw text only in "Technical details" (ADR-0027, drafted with this package); imports and resource validation converted; import dialogs: `accept` on file inputs, what kind of file and where it comes from, license "unknown" translated (audit 03 § W-3, W-4) | strong+review | 014, 016, 020 |
| 113 | Error codes, part 2: the remaining services; version format hint and next number in "Publish version" (audit 03 § W-13; split from 078) | cheap | 078 |
| 079 | Project metadata: shapes ETag follows title and license; what owners may change on a frozen project (audit 01 § AUDIT-14, AUDIT-26; Q54) | strong+review | 016 |
| 080 | Server limits: upload size and explicit Gunicorn timeout, import throttle per user, maximum for `limit`, project-wide SHACL report and exports cached per revision and throttled for anonymous (audit 02 § S-2, S-3, S-7; Q58) | strong+review | 025, 078 |
| 082 | Delete a wrongly imported frozen or continued project while nothing uses its releases (audit 01 § Q-A; Q53) | strong+review | 013 |
| 084 | Automatic rule checks: `scripts/check_rules.py` (size limits, raw SQL, seeds untouched, unused dependencies, STATUS length) in `make test`, route sweep test for permissions, remove `pyoxigraph`, shared test fixtures in `conftest.py` and one frontend API mock helper (audit 04 § Rules that could be checked; 05 #4) | cheap | 083 |
| 085 | Frontend bundle: routes loaded on demand (record form, form designer, setup), inactive locale on demand, size budget for the entry chunk in `frontend/scripts/test.sh` (audit 05 § Frontend bundle) | cheap | 020 |
| 086 | One access helper for routers (project + required permission + project kind) replacing 14 repeated preambles (audit 05 #3) | strong+review | 075 |
| 087 | Welcome area and first steps on the home page; role shown only for memberships; import summary for owners only; state words ("fixed") explained (audit 03 § W-7, W-8, W-16, W-17) | cheap | 020 |
| 088 | From form to records: next-step hints after designer save and publish; "Make my own copy" like the create dialog (title in the UI language, derived short name, preselected version, visible errors); one shared form-and-version chooser that tells same-titled forms apart and lists only published ones; titles in another language not pale italic (audit 03 § W-2, W-5, W-12, W-14, A-5; 05 #2) | cheap | 022 |
| 089 | Record form reading load: first sentence of help with "more", no repeated help in entries, German date entry converted, format named in hints, parent path instead of code in term search results (audit 03 § W-9, W-10, W-15) | strong | 024 |
| 090 | One wording and one count for hints and completeness check, a reason per result, link to the check near the record header (audit 03 § W-11) | strong | 076 |
| 091 | Same chapters in record form and form designer: one grouping rule; note to the KuR form authors about sections without a group (audit 03 § W-6) | cheap | 022, 024 |
| 092 | Accessibility pass: skip link, distinct names for "Add" buttons, translated dialog close label, two contrast tokens with the contrast test extended, axe check in the e2e run (audit 03 § Accessibility) | cheap | 020 |
| 093 | Audit leftovers: dependency vulnerability scan (`npm audit`, `pip-audit`) as a CI job, English pass of the three walkthrough journeys, hostile-input tests for the OWL importer, two-connection concurrency tests beyond WP-075 (audit README § Not covered) | cheap | – |
| 094 | Adding fields in the form designer: "Add field" in a section offers the properties that fit its class, a relation to another class adds a nested part (audit 03 § W-1; Q55 decided: option A) | strong+review | 022 |

## Production deployment (Q3, 2026-11-12)
The app at `https://tools.leiza.de/conserfairy/` behind the LEIZA Apache, images from ghcr.io. 081, 105–107 are done; 108 is built with a draft note until the data protection officer approves.

| WP | Title | Tier | Depends |
|---|---|---|---|
| 108 | Privacy page in the app (de + en, approved by the LEIZA data protection officer), login-page note, ORCID login stores only iD and name (Q6) | strong+review | 005, 073 |
| 109 | Record form validation without `eval` (an interpreting JSON Schema validator instead of ajv, same error mapping), then `'unsafe-eval'` dropped from the CSP (Q83) | strong | 024, 081 |

## Post-MVP · Phase 3 — Native vocabularies (to ~May 2027)
| WP | Title | Tier | Depends |
|---|---|---|---|
| 030 | Vocabulary CSV import into native projects, staging state, validation report (ADR-0007) | strong+review | 012, 013 |
| 031 | Vocabulary validation report endpoint (duplicates, parents, cycles, orphans) | cheap | 011 |
| 032 | Concept table editing: cells use the 111 editor, column picker by namespace, language switch + second language column, filters (ADR-0012; Q38) | cheap | 021, 111 |
| 033 | Tree editing for concepts and classes (hierarchy only): "move to…" dialog, drag & drop | strong | 111 |
| 034 | Sunburst view | cheap | 021 |
| 036 | SKOS export (Turtle, JSON-LD) and CSV export | cheap | 011 |
| 038 | Public resolver: URI routes, content negotiation for the conserFAIRy namespace (ADR-0020); w3id `conserfairy/*` redirects to `<app>/id/*` (Q3) | strong | 012, 036 |
| 039 | Vocabulary import in mode `reused` (re-mint notations, new scheme URI, `exactMatch`; conserFAIRy or own namespace) | strong+review | 014, 030 |
| 040 | Concept scheme and ontology header editor (view + edit via `ConceptScheme` / `OntologyHeader`; the RDF header is part of 036, ADR-0011) | cheap | 027 |
| 041 | Record CSV export and CSV template from profile | cheap | 025 |
| 042 | Graph view of a record project (React Flow); writes `ResourceLink` rows for records (references, concepts) so where-used works | cheap | 024 |
| 043 | Staged table import: invalid rows with cell errors, re-mint all | strong | 030, 032 |
| 044 | Structural (guide) concepts: stored flag, import option for `[label]` concepts, shown in the tree, never pickable (Q31) | strong | 018, 021 |

## Post-MVP · Phase 4 — Collaboration and ontology extension (to ~Aug 2027)
| WP | Title | Tier | Depends |
|---|---|---|---|
| 056 | Moderation: site-admin block of a project (hidden, source disabled, no new pins/derives/imports), dependents list and banner (Q34) | strong+review | 016, 018 |
| 055 | Site admin: transfer project ownership (admin action + API, audit entry), hint "add a second owner" in project settings (Q4) | strong+review | 010 |
| 050 | `Annotation`: comment threads, API and UI (ADR-0013, ADR-0018) | strong+review | 010, 011 |
| 051 | Change suggestions (patch, accept/reject closes thread) | strong+review | 050 |
| 052 | Discussion view: project-wide threads, open/closed filter | cheap | 051 |
| 053 | Extending a frozen ontology (own subclasses/properties in a `reused`/extension project, hide/relabel in profile) | strong | 022, 111 |
| 054 | Ontology graph view (React Flow, new dependency): classes and properties as nodes and edges, drag to connect (subclass, domain, range) for editable elements, frozen ones read-only | strong | 111 |

## Post-MVP · Phase 5 — External sources (to ~Oct 2027)
| WP | Title | Tier | Depends |
|---|---|---|---|
| 060 | `jskos` adapter (DANTE), source admin UI | strong+review | 018 |
| 061 | `sparql` adapter for Getty, latency spike, caching (Q10) | strong+review | 018 |
| 062 | Provenance and license UI, publish gate (ADR-0009) | cheap | 039 |
| 063 | Derive flow: reuse and extend a foreign vocabulary (upload or remote adapter) | strong+review | 039, 060 |
| 064 | Binding overrides editor + vocabulary overview in project settings | cheap | 022, 024 |
| 065 | Frankenvok: side-by-side trees, derive native copy with `exactMatch` | strong | 060, 033 |
| 066 | BACKLOG: SSSOM export, match suggestions | cheap | 039 |
| 067 | BACKLOG: remote ontology source adapter (TS4NFDI / OLS) | strong | 015, 018 |
| 068 | BACKLOG: `dcat:Dataset` export (after Q15) | cheap | 040 |
| 047 | BACKLOG: RDF view and download for every resource kind and release (SKOS, OWL, SHACL, records) under one naming scheme, and a package export (vocabularies + ontology + profile + records, counterpart of the package upload in the backlog); LOD export model (Q42) | strong | 025, 036 |
| 049 | BACKLOG: change history and undo of a user's own recent changes to concepts, ontology elements and records (incl. tree moves); needs an ADR next to ADR-0004 (Q44) | strong+review | 011, 024 |
| 048 | BACKLOG: entity records and PIDs for local IDs: referenced things (objects, interventions, samples, events) become records with their own page and a minted URI in the conserFAIRy namespace; `{identifier}` values can be promoted to such records (legacy ID kept as `crm:P1_is_identified_by`); public projects make them readable and resolvable (Q41) | strong+review | 024, 038 |

## URIs, versions and organisations (ADR-0025, ADR-0026)
One defining project per conserFAIRy URI, releases as versions with opt-in upgrades, organisations with their own namespace.
Batches E and F are done; G = 101–102 and 110 are open.

| WP | Title | Tier | Depends |
|---|---|---|---|
| 110 | Reusing ontology on a newer base release (compatibility report, reused copies updated; split from 099) | strong | 099 |
| 101 | Organisations created by site admins, members by ORCID iD, memberships with `source` (federation later) | strong+review | 010, 045 |
| 102 | Projects in an organisation's namespace (`BASE_URI/segment/slug/`), organisation admins as owners | strong+review | 096, 101 |
| 103 | BACKLOG: organisations as record values: source of registered organisations, ROR/Wikidata lookup (outbound) | strong+review | 101 |
| 104 | BACKLOG: federated academic login (NFDI AAI / DFN-AAI) as a second login; `federation` memberships from claims | strong+review | 101 |

## Phase 6 — Hardening (to end 2027)
Docs, accessibility, import tutorial, legal pages, performance with a large vocabulary, backup/restore drill, security review, Oxigraph read model.

