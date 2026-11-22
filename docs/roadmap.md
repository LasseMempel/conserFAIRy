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

## Order of the next batches (human, 2026-11-12; 2026-11-17; 2026-11-18; 2026-11-20; 2026-11-22)
The only place the order is written. Every Prepare starts here with the first line; when every package of a batch is done, its line goes
(at batch end, AGENTS.md § Batch cycle 4; `make next` fails while a finished line stays). Lines 2–6 are the demo target for the meeting
on 2026-11-27 (dev server, so 109 and 167 are not needed for it; human 2026-11-18). A seam audit (`docs/audit/`) follows line 2; the
2026-11 audit rows wait for it, except 076.
1. Test suite audit: 190 (human 2026-11-20, before the documentation CSV adds tests to the record area; 2026-11-22: right after the batch Addresses and organisations, report only).
2. KuR data model for the demo: 182 (seed change, Q109).
3. Graph overhaul: 178, 129, 159.
4. RDF everywhere: 036, 179, 076, 047, 038.
5. Comments: 050, 052.
6. FrankenVoc on conserFAIRy vocabularies: 065 (if there is time before the meeting).
7. Documentation CSV (ADR-0030): 041, 138, 164, 165.
8. Form designer after the two structure spikes (Q135): 181, 172, 177, 170, 171 (170 and 171 may be replaced by the structure view).
9. Then the special-case audit 187, 183, FrankenOnt 180, adapters (060, 067, 061), 130, 131, 110, 143, the 2026-11 audit rows, Phase 3.
10. Usability: 174, 175, 173, then 176.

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
| 178 | Graph overhaul, one graph component for ontology, vocabulary and records (042 reuses it): focus on a node (only nodes connected by properties, depth 1, a step to 2, breadcrumb back, "show all"), search that jumps to a node, a toolbar next to the selected node and the same actions in a context menu (right-click, long press, "⋯"); click keeps opening the details; node and edge actions move out of the detail panel (human 2026-11-18: toolbar, no wheel, no double-click) | strong | 128 |
| 191 | Graph toolbar next to the selected node and context menu (right-click, long press, "⋯") with the same actions; node and edge actions leave the detail panel in the graph view (split from 178) | strong | 178 |
| 192 | Vocabulary graph on the shared graph component: terms as nodes, broader as edges, focus, search, toolbar (split from 178) | cheap | 178, 191 |
| 129 | Ontology views: flat list and tree (sub/super, for classes and properties) next to the graph, one selection, like the vocabulary views; sub-properties shown in the tree and in the edge tooltip, not as graph lines | strong | 178, 191 |
| 193 | Ontology graph look (Q124): no overlapping nodes in the layered layout, kinds of classes by colour token plus icon or border, edge shapes, legend (split from 129) | cheap | 178 |
| 130 | Chain after a data model release: form designer and documentation project offer the newer version in one guided step (check, use, publish the form, use it in the documentation) instead of four separate places | cheap | 088 |
| 131 | Year, date and time, multilingual text end to end: value types in "What is entered here?", record form inputs (year, date-time, one text per language), JSON Schema, validator, RDF writer (`xsd:gYear`, `xsd:dateTime`, `rdf:langString`); a text field may hold a language map (domain model change; Q102, split from 124) | strong | 124 |

## Usability (human, 2026-11-17)
Found while building a small example (vocabulary → ontology → form with several pages → records): what is needed exists, but the
way to it is hidden or crowded. Relations to classes with their own page default to *part of* and show as empty, uneditable sections;
field settings open only from the field name; the "first" page of a form has no value; deleting a published entry fails after its
warning; menus show more than a workflow needs; German wording is awkward. Order: journeys first (they decide what is shown), the
tutorial last (it describes the result). Questions: Q130–Q133.

| WP | Title | Tier | Depends |
|---|---|---|---|
| 170 | Designer guidance: a visible settings button on every field card, mode of a relation shown on its card, a new relation to a class with its own page starts as *pick existing* (else *part of*), a *part of* section without fields warns in the designer | strong | 156 |
| 171 | Record form: a *part of* section without fields says so instead of showing an empty, uneditable block (hint for form editors, nothing for others) | cheap | 156 |
| 172 | Drop the start page of a form: `default_class` leaves profile, API, SHACL exchange and generated schemas; "new record" without a word asks which page; KuR profile generator and example follow (seed change, Q109) | strong+review | 156 |
| 173 | Delete of a published entry (term, class, property): the dialog knows beforehand that the entry is in a release and offers "mark as no longer in use" instead of a delete that fails with an error after the warning | cheap+review | 115 |
| 174 | User journeys: walk the main workflows per role (vocabulary, data model, form, documentation, import, publish), list what each screen shows and decide per item: shown, behind "more", in technical details, or gone; result is a journey document (pattern of `docs/audit/`) plus one row per change | strong | – |
| 175 | Wording: plain and technical mode as a user setting (plain words vs. the usual Semantic Web/RDF/LOD terms), one glossary with both columns in de and en, German wording pass (Q131; amends ADR-0023) | strong+review | 174 |
| 177 | Record form opens on what to fill: obligation filter never hides every field and appears only with more than one level, no "other fields" heading without chapters, empty same-as section closed below the fields (Q133) | cheap | 024 |
| 176 | Tutorial: a guided first-use tour through the whole app (projects, vocabulary, data model, form pages and the three relation modes, documentation, import, publish) | strong | 170, 174, 175 |

## Things and CIDOC CRM (ADR-0028, ADR-0029; human, 2026-11-15)
Records are things with their own addresses; a form is a set of class forms with a mode per relation (*part of*, *linked list*, *pick
existing*); CIDOC CRM is the reference model, inheritance only as suggestions; same-as links between projects. PostgreSQL stays the
primary store. No second model next to the new one: today's profiles become one class form whose relations are all *part of*; demo records
are reseeded. Row sizes are estimates; Prepare splits by seam.

| WP | Title | Tier | Depends |
|---|---|---|---|
| 159 | "Based on": an optional field (never a forced step) in the create and edit form of classes and properties, opening a browser of the shipped reference models (CRM and extensions) to pick a superclass or superproperty; nothing of it in the form designer, which lists inherited properties behind a closed "More properties"; CRM checks only in the report, not while editing (Q134, amends ADR-0029 § 3, § 7) | strong | 137, 136, 178, 129 |
| 186 | Records minted like every other resource (ADR-0031): notation addresses fixed when first saved; identifier field, address following, record `replace` and the address dialog removed; another project's records resolve as link targets (absorbs 166 and 169; seed change) | strong+review | 141, 163 |
| 188 | Class forms named by their class (ADR-0031 § 3): `word` and its rules removed, "New record" and "+ add" by class; KuR form and example without words (seed change) | strong+review | 186 |
| 189 | Deprecate with a replacement, the same for every kind (records included, published or not): the replacement inherits the project's own links; slugs fixed at creation (ADR-0031 § 2, 4–6) | strong+review | 186 |
| 168 | Search at scale: parents of a page prefetched for record names, stored name column with a trigram index for the cross-project search (Q128, Q126 alternative) | strong+review | 139 |
| 041 | Documentation CSV template and export: "Download empty table" with the columns of the pinned form, record export in the same columns (ADR-0030 § 2, 5, 8) | cheap | 139, 142 |
| 138 | Documentation CSV import (API): one table into records of every class form, identity by identifier, relations by mode, terms looked up, dry run report per row and column (ADR-0030 § 1–7; replaces the interactive bulk-entry table, human 2026-11-17) | strong+review | 041 |
| 164 | Documentation CSV import (UI): upload, dry-run report with row and column, import or cancel, "update existing" | strong | 138 |
| 165 | Column mapping for the CSV import: assign own column names to form fields, kept per project (ADR-0030 § 9; backlog "Record import") | strong+review | 164 |
| 143 | Export "with inferred statements": inverse statements, CRM superclasses and superproperties, merged same-as links, on request; computed on the RDF graph the writer produces (Oxigraph has no reasoner), so a later inferred named graph uses the same code (ADR-0029 § 6, ADR-0028 § 13) | strong | 133, 140 |
| 183 | A property of a built-on model (CIDOC CRM) used directly between own classes: connecting them in the graph writes an `owl:allValuesFrom` restriction on the own class (union for several targets), drawn as an edge, plain words in the relation's detail, the restriction read-only under technical details; report check when the classes do not fit the property's domain or range; the form designer lists these relations as own properties; OWL importer reads and OWL export writes them (Q138; domain model change, amends ADR-0029 § 5) | strong | 178, 179 |
| 180 | FrankenOnt: a reference model or another released ontology side by side with the own ontology; classes and properties dragged into it keep their canonical URIs (ADR-0020; builds on 053/054 and the browser of 159; TS4NFDI ontologies with 067) | strong | 159, 178 |
| 181 | Linked lists: "+ link existing" next to "+ add" (same project only); the designer shows "belongs to one / several" on the relation (the back-reference field's `repeatable`); a record linked elsewhere moves only after a question when it may belong to one (Q136) | strong | 156 |
| 182 | KuR data model regenerated (`fixtures/build/`, seed change, Q109; human 2026-11-18): own KuR relation properties for every relation the form uses, each a subproperty of the CRM property used today, with KuR "applies to" and "value" (Q135 a), so the ontology view is connected; the object is the hub and lists its condition assessments, interventions, examinations, monitorings, samplings, risk assessments, conservation concepts and documentations; conservation concept and risk assessment become pages (an intervention links to its concept); conservation conditions, handling recommendations and previous environmental conditions become sections of the object; Dokumentation keeps the record metadata and links only to the object; default page: the object until 172; example project follows | strong | 186, 188, 189 |
| 145 | BACKLOG: documentation importer from RDF into class forms (CSV: ADR-0030, rows 041, 138, 164, 165) | strong+review | 142 |

## Audit 2026-11 follow-ups
Every finding of `docs/audit/2026-11/` is one of these rows, an open question, or listed as "no action" in the audit README
(§ Where each finding went). A package cites the audit sections it needs; nobody reads the audit as a whole. A finding with a
reproducing test is fixed when its `AUDIT-n` marker (`core/tests_audit.py`, `src/test/audit.test.tsx`) is removed and the test passes.

| WP | Title | Tier | Depends |
|---|---|---|---|
| 190 | Test suite audit (human 2026-11-20): tests that no longer earn their place (replaced behaviour, duplicates, implementation details, bent to pass) and production code only tests use, found with per-test coverage, vulture/knip and a read against the ADRs; report in `docs/audit/`, every finding a row or an open question; the method becomes part of the seam audit | strong | - |
| 187 | Special-case audit (human 2026-11-20): screen the codebase for per-kind rules, flags and code paths that one general rule could replace (AGENTS.md § Engineering rules, pattern ADR-0031); every finding becomes a roadmap row or an open question; report in `docs/audit/` | strong | - |
| 076 | RDF writer and SHACL report agree with the validator: literals typed by lexical form (integer, gYear, langString; decimal done in WP-161), values typed with their step class, empty values skipped, mandatory field with inner steps needs its own value, inverse step with a literal refused, numeric options normalised, severity of value problems in optional fields; one module of pure value helpers for validator and writer (audit 01 § AUDIT-2, 3, 4, 12, 13, 16, 25; 05 #1, #5; Q56, amends ADR-0010) | strong+review | 025 |
| 079 | Project metadata: shapes ETag follows title and license; what owners may change on a frozen project (audit 01 § AUDIT-14, AUDIT-26; Q54) | strong+review | 016 |
| 082 | Delete a wrongly imported frozen or continued project while nothing uses its releases (audit 01 § Q-A; Q53) | strong+review | 013 |
| 085 | Frontend bundle: routes loaded on demand (record form, form designer, setup), inactive locale on demand, size budget for the entry chunk in `frontend/scripts/test.sh` (audit 05 § Frontend bundle) | cheap | 020 |
| 086 | One access helper for routers (project + required permission + project kind) replacing 14 repeated preambles (audit 05 #3) | strong+review | 075 |
| 087 | Welcome area and first steps on the home page; role shown only for memberships; import summary for owners only; state words ("fixed") explained (audit 03 § W-7, W-8, W-16, W-17) | cheap | 020 |
| 088 | From form to records: next-step hints after designer save and publish; "Make my own copy" like the create dialog (title in the UI language, derived short name, preselected version, visible errors); one shared form-and-version chooser that tells same-titled forms apart and lists only published ones; titles in another language not pale italic (audit 03 § W-2, W-5, W-12, W-14, A-5; 05 #2) | cheap | 022 |
| 089 | Record form reading load: first sentence of help with "more", no repeated help in entries, German date entry converted, format named in hints, parent path instead of code in term search results (audit 03 § W-9, W-10, W-15) | strong | 024 |
| 090 | One wording and one count for hints and completeness check, a reason per result, link to the check near the record header (audit 03 § W-11) | strong | 076 |
| 091 | Same chapters in record form and form designer: one grouping rule; note to the KuR form authors about sections without a group (audit 03 § W-6) | cheap | 022, 024 |
| 092 | Accessibility pass: skip link, distinct names for "Add" buttons, translated dialog close label, two contrast tokens with the contrast test extended, axe check in the e2e run (audit 03 § Accessibility) | cheap | 020 |
| 093 | Audit leftovers: dependency vulnerability scan (`npm audit`, `pip-audit`) as a CI job, English pass of the three walkthrough journeys, hostile-input tests for the OWL importer, two-connection concurrency tests beyond WP-075 (audit README § Not covered) | cheap | – |

## Test audit 2026-11 follow-ups (WP-190)
Every finding of `docs/audit/2026-11-tests/README.md` is one of these rows or an open question (§ Where each finding went). A package
cites its finding ids (B, F, I, S, P); it deletes, merges or rewrites tests and drops the production code only tests reach, it adds no
behaviour. Before deleting a test it checks once more that the behaviour is asserted elsewhere (AGENTS.md "A failing test is a question").

| WP | Title | Tier | Depends |
|---|---|---|---|
| 195 | Backend record, form and export tests: drop the ADR-0031 leftovers and duplicates, merge service/API pairs and the record WRITERS matrices, assert codes and exported graphs instead of English text and private names (B1–B17) | strong | – |
| 196 | Backend project, import, ontology, release, permission and user tests: drop sweep-only permission tests and duplicates, fold the English strictness cases into the code tests, one CSRF test over all unsafe operations, codes instead of `detail` (B18–B35; Q159, Q160) | strong+review | – |
| 197 | Backend test infrastructure: `no_network` autouse in `core/conftest.py`, shared record and project helpers in `core/testing/`, module-scoped seeds for `seed_demo`, CIDOC and thesaurus tests (I1, I2, S1–S5) | cheap | – |
| 198 | Backend production code only tests reach: `HeaderService.in_scheme`/`top_concepts`, the `ResourceUpdate.local_id` rename branch, test-only parameters (`reserved`, `external`, `max_bytes`, `groups`/`per_group`, `base_uri`, `class_uri`, `**extra`) and their tests; endpoints per Q157 (P1–P10) | strong+review | – |
| 199 | Frontend record, form, designer, project and import tests: drop ADR-0031 leftovers and duplicates, notations instead of `<word>/<id>` fixtures, one RecordForm harness and `record()` factory in `src/test/`, one wiring test per form for server errors, roles instead of DOM structure (F1–F18) | strong | – |
| 200 | Frontend ontology, vocabulary, resource and lib tests: keep lib rules in lib tests and only the UI part in component tests (graph cap, move, relations, table view, value types), paging as a hook test, visible state instead of CSS classes and call counts (F19–F29) | cheap | – |
| 201 | Frontend production code only tests reach: `parentsOf`, `codedItems`, optional `structure` of `mergeRecords`, the `current` theme prop, `mayEdit?`, `data-placeholder`/`data-testid`, superfluous exports (P11–P18) | cheap | – |

## Production deployment (Q3, 2026-11-12)
The app at `https://tools.leiza.de/conserfairy/` behind the LEIZA Apache, images from ghcr.io. 081, 105–108 are done; the privacy page carries a draft note until the LEIZA data protection officer approves.

| WP | Title | Tier | Depends |
|---|---|---|---|
| 109 | Record form validation without `eval` (an interpreting JSON Schema validator instead of ajv, same error mapping), then `'unsafe-eval'` dropped from the CSP (Q83) | strong | 024, 081 |
| 167 | Bot policy before deployment: nginx request limit per address for `/api/` as a backstop; with LEIZA: edge challenge or WAF against distributed crawlers, global cap on concurrent anonymous API requests; cache headers on released exports (Q126) | strong+review | 081 |

## Post-MVP · Phase 3 — Native vocabularies (to ~May 2027)
| WP | Title | Tier | Depends |
|---|---|---|---|
| 030 | Vocabulary CSV import into native projects, staging state, validation report (ADR-0007) | strong+review | 012, 013 |
| 031 | Vocabulary validation report endpoint (duplicates, parents, cycles, orphans) | cheap | 011 |
| 121 | Class tree shows `subClassOf` parents outside the project (external superclasses as read-only nodes, droppable; label: resolved from readable/imported projects, else readable local name with an "outside" badge, else generic "external class"; address only in `TechnicalDetails`; no web fetch; human 2026-11-13); moves then act on all visible parents (Q94) | strong | 033 |
| 034 | Sunburst view | cheap | 021 |
| 036 | SKOS export (Turtle, JSON-LD) and CSV export | strong+review | 011 |
| 179 | OWL export of an ontology project and release (Turtle, JSON-LD, RDF/XML): classes, properties, union lists, inverses, deprecation, version IRI; round trip through the OWL importer as its test | strong+review | 025, 036 |
| 038 | Public resolver: URI routes, content negotiation for the conserFAIRy namespace (ADR-0020); w3id `conserfairy/*` redirects to `<app>/id/*` (Q3) | strong+review | 012, 036, 047, 179 |
| 039 | Vocabulary import in mode `reused` (re-mint notations, new scheme URI, `exactMatch`; conserFAIRy or own namespace) | strong+review | 014, 030 |
| 042 | Graph view of a record project (React Flow); where-used of terms and records (`ResourceLink` rows for records come with WP-155) | cheap | 024 |
| 043 | Staged table import: invalid rows with cell errors, re-mint all | strong | 030, 032 |
| 044 | Structural (guide) concepts: stored flag, import option for `[label]` concepts, shown in the tree, never pickable (Q31) | strong | 018, 021 |

## Post-MVP · Phase 4 — Collaboration and ontology extension (to ~Aug 2027)
| WP | Title | Tier | Depends |
|---|---|---|---|
| 056 | Moderation: site-admin block of a project (hidden, source disabled, no new pins/derives/imports), dependents list and banner (Q34) | strong+review | 016, 018 |
| 055 | Site admin: transfer project ownership (admin action + API, audit entry), hint "add a second owner" in project settings (Q4) | strong+review | 010 |
| 050 | `Annotation`: comment threads, API and UI (ADR-0013, ADR-0018) | strong+review | 010, 011 |
| 051 | BACKLOG: change suggestions (patch, accept/reject closes thread; postponed, human 2026-11-18) | strong+review | 050 |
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
| 065 | Frankenvok: side-by-side trees, derive a copy with `exactMatch`; first from released conserFAIRy vocabularies through the internal source, DANTE (060), Getty and TS4NFDI join as sources later (human 2026-11-18) | strong | 033 |
| 066 | BACKLOG: SSSOM export, match suggestions | cheap | 039 |
| 067 | BACKLOG: remote ontology source adapter (TS4NFDI / OLS) | strong | 015, 018 |
| 068 | BACKLOG: `dcat:Dataset` export (after Q15) | cheap | 040 |
| 047 | BACKLOG: RDF view and download for every resource kind and release (SKOS, OWL, SHACL, records) under one naming scheme, and a package export (vocabularies + ontology + profile + records, counterpart of the package upload in the backlog); LOD export model (Q42) | strong+review | 025, 036, 179 |
| 194 | Package export: records with their form, data model chain and vocabularies in one RDF dataset (named graph per release, manifest); LOD export model (Q42; split from 047) | strong+review | 047 |
| 049 | BACKLOG: change history and undo of a user's own recent changes to concepts, ontology elements and records (incl. tree moves); needs an ADR next to ADR-0004 (Q44) | strong+review | 011, 024 |
| 048 | BACKLOG: entity records and PIDs for local IDs: referenced things (objects, interventions, samples, events) become records with their own page and a minted URI in the conserFAIRy namespace; `{identifier}` values can be promoted to such records (legacy ID kept as `crm:P1_is_identified_by`); public projects make them readable and resolvable (Q41) | strong+review | 024, 038 |

## URIs, versions and organisations (ADR-0025, ADR-0026)
One defining project per conserFAIRy URI, releases as versions with opt-in upgrades, organisations with their own namespace.
Batches E and F are done; G = 101–102 and 110 are open.

| WP | Title | Tier | Depends |
|---|---|---|---|
| 110 | Reusing ontology on a newer base release (compatibility report, reused copies updated; split from 099) | strong | 099 |
| 101 | Organisations created by site admins, members by ORCID iD, memberships with `source` (federation later; API, UI → 184) | strong+review | 010, 045 |
| 102 | Projects in an organisation's namespace (`BASE_URI/segment/slug/`, API): `parse` reads the segment, organisation admins as fallback owners, organisation group in the record search | strong+review | 096, 101, 186 |
| 184 | Organisation page and members (UI; split from 101) | strong | 101 |
| 185 | Projects in organisations (UI): "Belongs to" in create and import, organisation in lists and header, built-on URIs follow the backend (WP-119); invented demo organisation holding the example project (seed change, Q109; split from 102) | strong | 102, 119, 184, 188 |
| 103 | BACKLOG: organisations as record values: source of registered organisations, ROR/Wikidata lookup (outbound) | strong+review | 101 |
| 104 | BACKLOG: federated academic login (NFDI AAI / DFN-AAI) as a second login; `federation` memberships from claims | strong+review | 101 |

## Phase 6 — Hardening (to end 2027)
Docs, accessibility, import tutorial, legal pages, performance with a large vocabulary, backup/restore drill, security review, Oxigraph read model.

