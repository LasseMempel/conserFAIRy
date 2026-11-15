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
The only place the order is written. Every Prepare starts here with the first line; when every package of a batch is done, its line goes
(at batch end, AGENTS.md § Batch cycle 4; `make next` fails while a finished line stays). Editing comes before audit C/D and organisations.
1. Formatting: 149, 152, 153, 154 (human, 2026-11-15: right after Foundation, before more code is written in the packed style).
2. Things slice: 134, 135 (one object with linked interventions, a picked person and a term, from form to record page to export).
3. Things 1: 137, 136, 139, 142.
4. Things 2: 138, 140, 141, 128, 144.
5. Then 129, 130, 131, 076, the rest of audit B–D, organisations (101, 102), 110, 143, Phase 3.

## Editing (human, 2026-11-12)
Vocabularies, ontologies and forms become editable. Paths: vocabularies in the detail view, tree (hierarchy) and table;
ontologies in the detail view and a graph view (drag and drop); forms in the form designer, incl. starting a new one.
One edit form generated from the property registry (ADR-0012, ADR-0016) serves concepts, classes and properties.
Batches Editing 1 (111, 114, 115, 116, 112) and Editing 2 (033, 054, 118, 053, 119) are done (archive: `docs/archive/roadmap-2026-11.md` § Editing); the next editing rows (117, 032, 123) stay in their phase sections.

## Data models for everyday users (human, 2026-11-14)
Found while trying the editors with a small example (vocabulary → ontology → form → records). Everyday users model classes, relations
and plain values (text, number, date) without OWL words or XSD addresses; the ontology views reuse vocabulary parts only where they fit
and get their own actions where ontologies need them; the graph becomes a pleasant main view. Questions: Q102–Q107 (Q102, Q105–Q107 decided). WP-125 and WP-126 were replaced by the Things rows below (ADR-0028, 2026-11-15).

| WP | Title | Tier | Depends |
|---|---|---|---|
| 124 | Value types in plain words: "New property" asks "What is entered here?" (text, whole or decimal number, date, yes/no, web address, a term from a vocabulary, another thing → class; Q102) and stores an object or datatype property with the matching XSD range; created from a class, "applies to" is preset, several classes allowed (132); class checkbox "Its entries are terms from a vocabulary" (ADR-0029 § 4); OWL words and XSD addresses only in `TechnicalDetails`; value type changeable until the first release (UI; API in 146) | strong | 114, 132, 146 |
| 146 | Property type change (API): optional `type` on resource update, datatype ↔ object property while in no release, else 409 with a code (split from 124, its D4) | strong+review | 132 |
| 150 | Inverse pairs follow each other: list changes swap into the reverse property, relation → value leaves the pair, value checks (no `inverseOf`, no class range), warnings in graph and form (Q111, Q112) | strong+review | 133, 146 |
| 151 | No guessed import versions: `resolve` drops the parent-IRI fallback, `seed_cidoc` names the stand-in releases (Q110) | strong+review | 120 |
| 127 | Ontology graph look: rounded nodes fitting long labels, plain background in the theme's colour (no dots), readable edge labels, theme tokens only; dagre stays (no force layout, Q106 decided 2026-11-14) | strong | 118 |
| 128 | Ontology graph content: "+ value" on a node opens 124's form; deprecated elements hidden by default, with a switch, in graph and class list; properties for every kind of thing (no domain) shown apart (relations as edges and values on nodes exist since WP-118) | strong | 124, 127 |
| 129 | Ontology views: list/tree and graph side by side for classes and properties (one selection); vocabulary parts reused only where they fit; ontology actions first ("add property", "add value"), "new entry below" and "is a kind of" in a secondary menu | strong | 128 |
| 130 | Chain after a data model release: form designer and documentation project offer the newer version in one guided step (check, use, publish the form, use it in the documentation) instead of four separate places | cheap | 088 |
| 131 | Year, date and time, multilingual text end to end: value types in "What is entered here?", record form inputs (year, date-time, one text per language), JSON Schema, validator, RDF writer (`xsd:gYear`, `xsd:dateTime`, `rdf:langString`); a text field may hold a language map (domain model change; Q102, split from 124) | strong | 124 |

## Things and CIDOC CRM (ADR-0028, ADR-0029; human, 2026-11-15)
Records are things with their own addresses; a form is a set of class forms with a mode per relation (*part of*, *linked list*, *pick
existing*); CIDOC CRM is the reference model, inheritance only as suggestions; same-as links between projects. PostgreSQL stays the
primary store. No second model next to the new one: today's profiles become one class form whose relations are all *part of*; demo records
are reseeded. Row sizes are estimates; Prepare splits by seam.

| WP | Title | Tier | Depends |
|---|---|---|---|
| 120 | CIDOC CRM and its extensions shipped as public frozen ontologies (seed command over `fixtures/seeds/cidoc/`: CRM 7.1.3, CRMsci, CRMinf, CRMdig, CRMarchaeo, CRMtex, CPM); importer fallbacks for missing title, prose version, overlong comments; mutual imports CRMsci ↔ CRMinf (Q93, ADR-0029 § 1) | strong+review | 015, 133 |
| 132 | Ontology model: "applies to" and "value" as lists with union meaning (`owl:unionOf` import and export), edit forms and graph (an edge per pair, connecting adds to the lists), no migration: dev databases are reset (ADR-0029 § 5) | strong+review | 118 |
| 133 | Inverse and equivalent elements: `inverseOf` on properties (imported, CRM pairs; "reverse name" in the editor), `equivalentClass`/`equivalentProperty` imported instead of ignored and editable (ADR-0029 § 6, ADR-0028 § 12) | strong+review | 132 |
| 134 | Things slice, backend: profiles as class forms (stored profiles migrated to one class form), records of every covered class, addresses `<word>/<id>`, nesting `list`/`reference` to own class forms, `ResourceLink` rows for records (from WP-042), record export with addresses (ADR-0028 § 1–5, 8) | strong+review | 024, 025 |
| 135 | Things slice, frontend: a page per record, linked list under its parent ("+ add" with the link preset), pick existing in the project, any class form as a start; designer: add a class form and set a relation's mode | strong | 134 |
| 137 | Property candidates across built-on releases: properties inherited through CRM superclasses, term classes detected, properties for several classes; `Project.imports` may hold cycles (CRMsci ↔ CRMinf, WP-120), traverse with a visited set (ADR-0029 § 3–5) | strong+review | 120, 132 |
| 136 | Form designer from the ontology: a class form starts with its own properties ticked, CRM ones collapsed, "make our own based on this" (subproperty); reverse relations; word and identifier field; vocabulary default per term class; plain words for chapters and parts (replaces 125, 126) | strong+review | 134, 137 |
| 139 | Picking things: search order project → organisation → public documentation projects → address by hand; names from the ontology's name properties, else class and key values; name kept with links to other projects (ADR-0028 § 6–7) | strong+review | 135 |
| 142 | SHACL per class form: import (KuR: one class form per node shape, mode rules of ADR-0028 § 10) and export (one node shape per class); KuR form and demo data reseeded | strong+review | 134 |
| 138 | Bulk entry: a linked list as a table (rows = records, columns = their fields, terms in cells), copy the row above | strong | 135 |
| 140 | Same as: `sameAs`/`seeAlso` on records, "Same as" panel on every entry by kind, incoming links from readable projects, link dialog with both classes and the chain (ADR-0028 § 11–13) | strong+review | 133, 139 |
| 141 | Record addresses: changed with the identifier before a release; after it a new record replaces the old one (deprecated, own links moved); word rules (ADR-0028 § 2) | strong+review | 134 |
| 144 | Ontology checks against CRM (warnings only): class without CRM superclass, property without CRM superproperty, term property not under `P2_has_type` (ADR-0029 § 7) | cheap | 120, 132 |
| 143 | Export "with inferred statements": inverse statements, CRM superclasses and superproperties, merged same-as links, on request (ADR-0029 § 6, ADR-0028 § 13) | strong | 133, 140 |
| 145 | BACKLOG: documentation importer (RDF, CSV) to make legacy records FAIR into class forms | strong+review | 142 |

## Audit 2026-11 follow-ups
Every finding of `docs/audit/2026-11/` is one of these rows, an open question, or listed as "no action" in the audit README
(§ Where each finding went). A package cites the audit sections it needs; nobody reads the audit as a whole. A finding with a
reproducing test is fixed when its `AUDIT-n` marker (`core/tests_audit.py`, `src/test/audit.test.tsx`) is removed and the test passes.

| WP | Title | Tier | Depends |
|---|---|---|---|
| 076 | RDF writer and SHACL report agree with the validator: literals typed by lexical form (decimal, integer, gYear, langString), values typed with their step class, empty values skipped, mandatory field with inner steps needs its own value, inverse step with a literal refused, numeric options normalised, severity of value problems in optional fields; one module of pure value helpers for validator and writer (audit 01 § AUDIT-1, 2, 3, 4, 12, 13, 16, 25; 05 #1, #5; Q56, amends ADR-0010) | strong+review | 025 |
| 079 | Project metadata: shapes ETag follows title and license; what owners may change on a frozen project (audit 01 § AUDIT-14, AUDIT-26; Q54) | strong+review | 016 |
| 082 | Delete a wrongly imported frozen or continued project while nothing uses its releases (audit 01 § Q-A; Q53) | strong+review | 013 |
| 084 | Automatic rule checks: `scripts/check_rules.py` (size limits, raw SQL, seeds untouched, unused dependencies) in `make test`, route sweep test for permissions, remove `pyoxigraph` (audit 04 § Rules that could be checked) | cheap | 083 |
| 147 | Shared test fixtures: cross-module fixture imports into `conftest.py`, one frontend API mock helper instead of 34 repeated `vi.mock` lists (audit 05 #4; split from 084) | cheap | – |
| 149 | Formatter in `make test`: Prettier and `ruff format` at 120 characters (human, 2026-11-15); one reformat commit in `.git-blame-ignore-revs`; what goes over the WP-084 limits is allow-listed for 152–154 | cheap+review | 084 |
| 152 | Backend splits after the reformat: profile API schemas, `ResourceService` batch path, importer mappers (split from 149) | cheap+review | 149 |
| 153 | Resource editor context: shared props (`slug`, `context`, `terms`, `refs`, `builtOn`) of `resource-detail`, `shaped-forms`, `editable-cell` from one context; split its components (split from 149) | strong | 149 |
| 154 | Frontend splits after the reformat: profile designer, create dialog, record editor, theme provider, ontology graph; empties the frontend allow-list (split from 149) | cheap | 149 |
| 085 | Frontend bundle: routes loaded on demand (record form, form designer, setup), inactive locale on demand, size budget for the entry chunk in `frontend/scripts/test.sh` (audit 05 § Frontend bundle) | cheap | 020 |
| 086 | One access helper for routers (project + required permission + project kind) replacing 14 repeated preambles (audit 05 #3) | strong+review | 075 |
| 087 | Welcome area and first steps on the home page; role shown only for memberships; import summary for owners only; state words ("fixed") explained (audit 03 § W-7, W-8, W-16, W-17) | cheap | 020 |
| 088 | From form to records: next-step hints after designer save and publish; "Make my own copy" like the create dialog (title in the UI language, derived short name, preselected version, visible errors); one shared form-and-version chooser that tells same-titled forms apart and lists only published ones; titles in another language not pale italic (audit 03 § W-2, W-5, W-12, W-14, A-5; 05 #2) | cheap | 022 |
| 089 | Record form reading load: first sentence of help with "more", no repeated help in entries, German date entry converted, format named in hints, parent path instead of code in term search results (audit 03 § W-9, W-10, W-15) | strong | 024 |
| 090 | One wording and one count for hints and completeness check, a reason per result, link to the check near the record header (audit 03 § W-11) | strong | 076 |
| 091 | Same chapters in record form and form designer: one grouping rule; note to the KuR form authors about sections without a group (audit 03 § W-6) | cheap | 022, 024 |
| 092 | Accessibility pass: skip link, distinct names for "Add" buttons, translated dialog close label, two contrast tokens with the contrast test extended, axe check in the e2e run (audit 03 § Accessibility) | cheap | 020 |
| 093 | Audit leftovers: dependency vulnerability scan (`npm audit`, `pip-audit`) as a CI job, English pass of the three walkthrough journeys, hostile-input tests for the OWL importer, two-connection concurrency tests beyond WP-075 (audit README § Not covered) | cheap | – |

## Production deployment (Q3, 2026-11-12)
The app at `https://tools.leiza.de/conserfairy/` behind the LEIZA Apache, images from ghcr.io. 081, 105–108 are done; the privacy page carries a draft note until the LEIZA data protection officer approves.

| WP | Title | Tier | Depends |
|---|---|---|---|
| 109 | Record form validation without `eval` (an interpreting JSON Schema validator instead of ajv, same error mapping), then `'unsafe-eval'` dropped from the CSP (Q83) | strong | 024, 081 |

## Post-MVP · Phase 3 — Native vocabularies (to ~May 2027)
| WP | Title | Tier | Depends |
|---|---|---|---|
| 030 | Vocabulary CSV import into native projects, staging state, validation report (ADR-0007) | strong+review | 012, 013 |
| 031 | Vocabulary validation report endpoint (duplicates, parents, cycles, orphans) | cheap | 011 |
| 121 | Class tree shows `subClassOf` parents outside the project (external superclasses as read-only nodes, droppable; label: resolved from readable/imported projects, else readable local name with an "outside" badge, else generic "external class"; address only in `TechnicalDetails`; no web fetch; human 2026-11-13); moves then act on all visible parents (Q94) | strong | 033 |
| 034 | Sunburst view | cheap | 021 |
| 036 | SKOS export (Turtle, JSON-LD) and CSV export | cheap | 011 |
| 038 | Public resolver: URI routes, content negotiation for the conserFAIRy namespace (ADR-0020); w3id `conserfairy/*` redirects to `<app>/id/*` (Q3) | strong | 012, 036 |
| 039 | Vocabulary import in mode `reused` (re-mint notations, new scheme URI, `exactMatch`; conserFAIRy or own namespace) | strong+review | 014, 030 |
| 041 | Record CSV export and CSV template from profile | cheap | 025 |
| 042 | Graph view of a record project (React Flow); where-used of terms and records (`ResourceLink` rows for records come with WP-134) | cheap | 024 |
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
| 122 | Stop building on another ontology, UI: remove a whole built-on release (`DELETE …/imports/{project}`, WP-053) when no copies from it remain; the refusal lists the copies left | cheap | 119 |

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
| 102 | Projects in an organisation's namespace (`BASE_URI/segment/slug/`), organisation admins as owners; built-on URIs in the UI follow the backend (WP-119) | strong+review | 096, 101, 119 |
| 103 | BACKLOG: organisations as record values: source of registered organisations, ROR/Wikidata lookup (outbound) | strong+review | 101 |
| 104 | BACKLOG: federated academic login (NFDI AAI / DFN-AAI) as a second login; `federation` memberships from claims | strong+review | 101 |

## Phase 6 — Hardening (to end 2027)
Docs, accessibility, import tutorial, legal pages, performance with a large vocabulary, backup/restore drill, security review, Oxigraph read model.

