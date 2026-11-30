# Roadmap 2026-11 (archive)

Finished rows of the MVP follow-ups, audit, production and URI sections (moved 2026-11-13). Read a row only when a package cites its ID.

## MVP follow-ups

| WP | Title | Tier | Depends |
|---|---|---|---|
| 072 | Same URIs in several projects: warning on import/create (no refusal, URIs prove no authorship), safe link resolution (private copies never break or receive links), seeds skip by URI (Q51); deleting a project or resource that other projects link to (audit AUDIT-8) | strong+review | 014, 015, 016, 027 |
| 074 | Browser copies keep their base version: form designer revision, draft base and merge on restore, merge units from the schema, form refresh after a re-pin (ADR-0024; audit AUDIT-20–24) | strong | 022, 024 |
| 075 | Record writes and pin under one project lock; record type follows the pin; resources API refuses documentation projects (ADR-0024; audit AUDIT-5–7; Q57) | strong+review | 024 |

## Audit 2026-11 follow-ups

| WP | Title | Tier | Depends |
|---|---|---|---|
| 081 | Deployment hardening: placeholder secret key refused whenever `DEBUG` is off, `check --deploy` in the entrypoint, Content-Security-Policy, `/admin/` not public, headless spec only in `DEBUG` (audit 02 § S-4, S-6, S-11) | strong+review | 002 |
| 083 | Workflow: apply `docs/audit/2026-11/04-workflow-proposal.patch` (size cap, seams section, tier by path, open review notes become rows, checks in `wp_status.py`) and the model-per-tier table (audit 04) | cheap | – |
| 077 | Importer hardening: readable 422 for deeply nested JSON-LD and recursive `sh:in` lists, root class must be an IRI, bidirectional and zero-width characters in labels (audit 01 § AUDIT-9, 10, 11; 02 § S-12) | strong+review | 014, 016 |
| 078 | Error codes, part 1: services return code + parameters, the UI translates (de + en), raw text only in "Technical details" (ADR-0027, drafted with this package); imports and resource validation converted; import dialogs: `accept` on file inputs, what kind of file and where it comes from, license "unknown" translated (audit 03 § W-3, W-4) | strong+review | 014, 016, 020 |
| 080 | Server limits: upload size and explicit Gunicorn timeout, import throttle per user, maximum for `limit`, project-wide SHACL report and exports cached per revision and throttled for anonymous (audit 02 § S-2, S-3, S-7; Q58) | strong+review | 025, 078 |
| 113 | Error codes, part 2: the remaining services; version format hint and next number in "Publish version" (audit 03 § W-13; split from 078) | cheap | 078 |
| 094 | Adding fields in the form designer: "Add field" in a section offers the properties that fit its class, a relation to another class adds a nested part (audit 03 § W-1; Q55 decided: option A) | strong+review | 022 |

## Production deployment (Q3, 2026-11-12)

| WP | Title | Tier | Depends |
|---|---|---|---|
| 105 | The app under a path prefix (`URL_PREFIX=/conserfairy`): SPA, API, allauth/ORCID callback, admin, static, cookie paths and names | strong+review | 002, 004 |
| 106 | Release images built by GitHub Actions on version tags (ghcr.io), `docker-compose.prod.yml`, `.env.production.example`, seeds in the image, logos committed, production install docs | strong+review | 081, 105 |
| 107 | `make_site_admin <orcid>` management command (promote, revoke, never the last superuser) | strong+review | 005 |
| 108 | Privacy page in the app (de + en, approved by the LEIZA data protection officer), login-page note, ORCID login stores only iD and name (Q6) | strong+review | 005, 073 |

## Post-MVP · Phase 3 — Native vocabularies (to ~May 2027)

| WP | Title | Tier | Depends |
|---|---|---|---|
| 045 | Member management UI: list, add by ORCID iD, change role, remove (owner only; last-owner rule from the API) | cheap | 020 |
| 040 | Concept scheme and ontology header editor (view + edit via `ConceptScheme` / `OntologyHeader`; the RDF header is part of 036, ADR-0011) | strong+review | 027, 114 |

## URIs, versions and organisations (ADR-0025, ADR-0026; proposed 2026-11-12)

| WP | Title | Tier | Depends |
|---|---|---|---|
| 095 | Version IRIs for releases (platform computed, foreign from `owl:versionIRI`); `imports` points to one release per project | strong | 013, 015, 016 |
| 096 | A conserFAIRy URI is defined by one project: imports refuse kept platform URIs, reused ontology elements reference a release, links resolve to the defining project | strong+review | 072, 095 |
| 097 | Other projects see a vocabulary's released concepts only; unpublished vocabularies not offered | strong | 018, 023 |
| 098 | Newer edition of a frozen import as a new release of the same project (diff report, removed → deprecated; Q51) | strong+review | 014, 015, 095 |
| 099 | Profile on a newer data model release (compatibility report; Q80 compare by URI) | strong | 022, 095 |
| 100 | Documentation on a newer form release where paths stayed the same (dry-run report; first answer to Q43) | strong | 024, 075 |

## Editing (batch Editing 1, done 2026-11-13)

| WP | Title | Tier | Depends |
|---|---|---|---|
| 111 | Resource writes carry their base version (`updated_at` on PUT and deprecate, 409 + current; ADR-0024); other projects see only released content in links (Q82) and the browse tree (Q81). API part of editing | strong+review | 021, 078 |
| 114 | Edit form in the detail view: one form from the property registry for concepts, classes and properties of editable projects (create, create child, edit incl. parent; plain property labels, project languages, 409 conflict dialog); absorbs 035 and 037 | strong | 111 |
| 115 | Deprecate (with replacement) and delete while unreleased in the detail view | cheap | 114 |
| 116 | Ontology property table shows every property: pages through the 500-item cap or loads on demand, total shown, never cut silently (Q86) | cheap | 080 |
| 112 | Start a new form: choose the data model release and what is documented, title and license, then straight into the form designer (an empty profile project gets its `Profile` row) | strong+review | 022, 094 |

## Editing (batch Editing 2, done 2026-11-13)

| WP | Title | Tier | Depends |
|---|---|---|---|
| 033 | Tree editing for concepts and classes (hierarchy only): "move to…" dialog, drag & drop (undo: WP-049) | strong | 114 |
| 053 | Build on another ontology in the app, API: `builds_on` at creation, imports and reused elements taken from a release (ADR-0025 B3); own subclasses/properties via the resource API | strong+review | 022, 114 |
| 119 | Build on another ontology, UI: create option, find before create (built-on releases searched in new class/property and parent/domain/range), "Take from …" dialog, remove unused reused elements | strong | 053 |
| 054 | Ontology graph view, read-only (React Flow + dagre, new dependencies): neighbourhood of a class, relations as edges | strong | 114 |
| 118 | Graph view: drag to connect (subclass, new relation), remove own edges; frozen and reused elements read-only | strong | 054 |

## Editing (batch Editing 3, done 2026-11-13)

| WP | Title | Tier | Depends |
|---|---|---|---|
| 117 | Resource list sorts and filters server-side (`sort`, `lang`, `missing`, `status`, `under`; `q` on the type's label, Q89); API for 032 | strong+review | 021, 111 |
| 032 | Concept table view: column picker by registry group, sort, filters, second language column, view kept per project (ADR-0012; Q38) | strong | 114, 117 |
| 123 | Concept table: editing in the cell with the 114 inputs (text in the cell, parent by label, lists in a popover; 409 conflict dialog) | strong | 032 |

## Foundation (batches Data models, Things and CIDOC CRM, Foundation; done 2026-11-15)

| WP | Title | Tier | Depends |
|---|---|---|---|
| 124 | Value types in plain words: "New property" asks "What is entered here?" (text, whole or decimal number, date, yes/no, web address, a term from a vocabulary, another thing → class; Q102) and stores an object or datatype property with the matching XSD range; created from a class, "applies to" is preset, several classes allowed (132); class checkbox "Its entries are terms from a vocabulary" (ADR-0029 § 4); OWL words and XSD addresses only in `TechnicalDetails`; value type changeable until the first release (UI; API in 146) | strong | 114, 132, 146 |
| 146 | Property type change (API): optional `type` on resource update, datatype ↔ object property while in no release, else 409 with a code (split from 124, its D4) | strong+review | 132 |
| 150 | Inverse pairs follow each other: list changes swap into the reverse property, relation → value leaves the pair, value checks (no `inverseOf`, no class range), warnings in graph and form (Q111, Q112) | strong+review | 133, 146 |
| 151 | No guessed import versions: `resolve` drops the parent-IRI fallback, `seed_cidoc` names the stand-in releases (Q110) | strong+review | 120 |
| 127 | Ontology graph look: rounded nodes fitting long labels, plain background in the theme's colour (no dots), readable edge labels, theme tokens only; dagre stays (no force layout, Q106 decided 2026-11-14) | strong | 118 |
| 120 | CIDOC CRM and its extensions shipped as public frozen ontologies (seed command over `fixtures/seeds/cidoc/`: CRM 7.1.3, CRMsci, CRMinf, CRMdig, CRMarchaeo, CRMtex, CPM); importer fallbacks for missing title, prose version, overlong comments; mutual imports CRMsci ↔ CRMinf (Q93, ADR-0029 § 1) | strong+review | 015, 133 |
| 132 | Ontology model: "applies to" and "value" as lists with union meaning (`owl:unionOf` import and export), edit forms and graph (an edge per pair, connecting adds to the lists), no migration: dev databases are reset (ADR-0029 § 5) | strong+review | 118 |
| 133 | Inverse and equivalent elements: `inverseOf` on properties (imported, CRM pairs; "reverse name" in the editor), `equivalentClass`/`equivalentProperty` imported instead of ignored and editable (ADR-0029 § 6, ADR-0028 § 12) | strong+review | 132 |
| 084 | Automatic rule checks: `scripts/check_rules.py` (size limits, raw SQL, seeds untouched, unused dependencies) in `make test`, route sweep test for permissions, remove `pyoxigraph` (audit 04 § Rules that could be checked) | cheap | 083 |
| 147 | Shared test fixtures: cross-module fixture imports into `conftest.py`, one frontend API mock helper instead of 34 repeated `vi.mock` lists (audit 05 #4; split from 084) | cheap | – |

## Formatting (batch Formatting, done 2026-11-15)

| WP | Title | Tier | Depends |
|---|---|---|---|
| 149 | Formatter in `make test`: Prettier and `ruff format` at 120 characters (human, 2026-11-15); one reformat commit in `.git-blame-ignore-revs`; what goes over the WP-084 limits is allow-listed for 152–154 | cheap+review | 084 |
| 152 | Backend splits after the reformat: profile API schemas, `ResourceService` batch path, importer mappers (split from 149) | cheap+review | 149 |
| 153 | Resource editor context: shared props (`slug`, `context`, `terms`, `refs`, `builtOn`) of `resource-detail`, `shaped-forms`, `editable-cell` from one context; split its components (split from 149) | strong | 149 |
| 154 | Frontend splits after the reformat: profile designer, create dialog, record editor, theme provider, ontology graph; empties the frontend allow-list (split from 149) | cheap | 149 |

## Things slice (batch Things slice, done 2026-11-16)

| WP | Title | Tier | Depends |
|---|---|---|---|
| 134 | Profiles as class forms: `class_forms` + `default_class` instead of `root_class` + `fields`; every reader of profile content (API, releases, upgrades, SHACL writer/importer, records, designer) follows (ADR-0028 § 3) | strong+review | 024, 025 |
| 148 | Records of every class form: addresses `<word>/<id>` (identifier field or UUID), validation per class form, `list`/`reference` fields as references, schema per class, `q` search, export with addresses (ADR-0028 § 1–4, 8) | strong+review | 134 |
| 155 | Record links: `ResourceLink` rows for records (with `inverse`), linked lists read through `GraphService`, parent counts as warnings, delete rules (ADR-0028 § 5, 7, 8) | strong+review | 148 |
| 135 | Record pages per class: a page per record at its address, "New …" from any class form, pick existing in the project with "create new" | strong | 148 |
| 157 | Every class form has a word: required, not `new`, defaults with suffix; addresses always `<word>/<id>`; "New …" offers every class form (Q117) | strong+review | 135 |
| 156 | Linked lists on the record page ("+ add" with the link preset); designer: list and add class forms, set a relation's mode | strong | 135, 155, 157 |

## Things 1 (batch Things 1, done 2026-11-16)

| WP | Title | Tier | Depends |
|---|---|---|---|
| 137 | Property candidates across built-on releases: properties inherited through CRM superclasses, term classes detected, properties for several classes; `Project.imports` may hold cycles (CRMsci ↔ CRMinf, WP-120), traverse with a visited set (ADR-0029 § 3–5) | strong+review | 120, 132 |
| 136 | Form designer from the ontology: a class form starts with its own properties ticked, CRM ones collapsed, reverse relations, several value classes, term ranges become term fields (replaces 125, 126; settings → 158, own subproperty → 159) | strong | 134, 137, 156 |
| 158 | Class form settings in the designer: word, identifier field, vocabulary default per term class (`target_class` on term fields), plain words for chapters and parts (split from 136) | strong+review | 136, 137 |
| 142 | SHACL per class form: several root shapes, relation modes (`cfy:nesting`), linked lists written and read back (ADR-0028 § 10, Q116; KuR reseed → 161) | strong+review | 134, 148, 155 |
| 161 | KuR form as class forms: generator writes one root shape per class form with modes, reproducible output (Q114), demo data and example reseeded | cheap | 142, 137 |

## Things 2 (batch Things 2, done 2026-11-17)

| WP | Title | Tier | Depends |
|---|---|---|---|
| 139 | Picking things (API): names from the ontology's name properties, else class and key values; one search over the project, the user's documentation projects and public ones; `{uri, label}` picks (ADR-0028 § 6–7; UI → 160) | strong+review | 135, 137 |
| 160 | Picking things (UI): grouped results, address by hand, a foreign pick keeps its name, "no longer available" (split from 139) | strong | 139 |
| 140 | Same as and connections (API): `sameAs`/`seeAlso` on records; "Connections": incoming links of readable projects per entry, grouped by relation (ADR-0028 § 11–13 as amended 2026-11-17; UI → 162) | strong+review | 133, 139 |
| 162 | Same as and connections (UI): same-as section in the record form and page, "Connections" section on every entry page (split from 140) | strong | 140, 160 |
| 144 | Ontology checks against CRM (warnings only): class without CRM superclass, property without CRM superproperty, term property not under `P2_has_type` (ADR-0029 § 7) | strong+review | 120, 132 |

## Things 3 (batch Things 3, done 2026-11-17)

| WP | Title | Tier | Depends |
|---|---|---|---|
| 128 | Ontology graph content: "+ value" on a node opens 124's form; deprecated elements hidden by default, with a switch, in graph and class list; properties for every kind of thing (no domain) shown apart; switch for the classes of built-on data models, off by default (relations as edges and values on nodes exist since WP-118) | strong | 124, 127 |
| 141 | Record addresses (API): changed with the identifier before a release; after it `replace` creates a new record and deprecates the old one (own links moved); word rules (ADR-0028 § 2; UI → 163) | strong+review | 148 |
| 163 | Record addresses (UI): editor follows the new address, "Create a corrected record", replaced records hidden and linked (split from 141) | strong | 141 |

## Absorbed at the Prepare of batch Addresses and organisations (2026-11-20, ADR-0031 → WP-186)

| WP | Title | Tier | Depends |
|---|---|---|---|
| 166 | Record URIs of other projects resolve: `UriBuilder.parse` accepts `slug/word/id`, `version` refused as a class form word; `{uri}` picks and `sameAs` rows get their target, detached on delete and rename (Q127) | strong+review | 141 |
| 169 | Pinned class forms name their identifier field (`PinnedClassForm.identifier_field`); "Keep the old address" restores exactly that field instead of guessing by `normaliseId`, and the frontend copy of `RecordAddress.normalise` goes (shortcut of WP-163) | cheap+review | 163 |

## Addresses and organisations (batch Addresses and organisations, done 2026-11-22)

| WP | Title | Tier | Depends |
|---|---|---|---|
| 186 | Records minted like every other resource (ADR-0031): notation addresses fixed when first saved; identifier field, address following, record `replace` and the address dialog removed; another project's records resolve as link targets (absorbs 166 and 169; seed change) | strong+review | 141, 163 |
| 188 | Class forms named by their class (ADR-0031 § 3): `word` and its rules removed, "New record" and "+ add" by class; KuR form and example without words (seed change) | strong+review | 186 |
| 189 | Deprecate with a replacement, the same for every kind (records included, published or not): the replacement inherits the project's own links; slugs fixed at creation (ADR-0031 § 2, 4–6) | strong+review | 186 |
| 101 | Organisations created by site admins, members by ORCID iD, memberships with `source` (federation later; API, UI → 184) | strong+review | 010, 045 |
| 102 | Projects in an organisation's namespace (`BASE_URI/segment/slug/`, API): `parse` reads the segment, organisation admins as fallback owners, organisation group in the record search | strong+review | 096, 101, 186 |
| 184 | Organisation page and members (UI; split from 101) | strong | 101 |
| 185 | Projects in organisations (UI): "Belongs to" in create and import, organisation in lists and header, built-on URIs follow the backend (WP-119); invented demo organisation holding the example project (seed change, Q109; split from 102) | strong | 102, 119, 184, 188 |

## Test suite audit (batch Test suite audit, done 2026-11-22)

| WP | Title | Tier | Depends |
|---|---|---|---|
| 190 | Test suite audit (human 2026-11-20): tests that no longer earn their place (replaced behaviour, duplicates, implementation details, bent to pass) and production code only tests use, found with per-test coverage, vulture/knip and a read against the ADRs; report in `docs/audit/`, every finding a row or an open question; the method becomes part of the seam audit | strong | - |
| 182 | KuR data model regenerated (`fixtures/build/`, seed change, Q109; human 2026-11-18): own KuR relation properties for every relation the form uses, each a subproperty of the CRM property used today, with KuR "applies to" and "value" (Q135 a), so the ontology view is connected; the object is the hub and lists its condition assessments, interventions, examinations, monitorings, samplings, risk assessments, conservation concepts and documentations; conservation concept and risk assessment become pages (an intervention links to its concept); conservation conditions, handling recommendations and previous environmental conditions become sections of the object; Dokumentation keeps the record metadata and links only to the object; default page: the object until 172; example project follows | strong | 186, 188, 189 |
| 204 | "My organisations" in the sidebar below "My projects"; "New project" on the organisation page for its members, with "Belongs to" preset (Q155, human 2026-11-24) | cheap | 184, 185 |

## Graph overhaul (batch Graph overhaul, done 2026-11-25)
| WP | Title | Tier | Depends |
|---|---|---|---|
| 178 | Graph overhaul, one graph component for ontology, vocabulary and records (042 reuses it): focus on a node (only nodes connected by properties, depth 1, a step to 2, breadcrumb back, "show all"), search that jumps to a node, a toolbar next to the selected node and the same actions in a context menu (right-click, long press, "⋯"); click keeps opening the details; node and edge actions move out of the detail panel (human 2026-11-18: toolbar, no wheel, no double-click) | strong | 128 |
| 191 | Graph toolbar next to the selected node and context menu (right-click, long press, "⋯") with the same actions; node and edge actions leave the detail panel in the graph view (split from 178) | strong | 178 |
| 129 | Ontology views: flat list and tree (sub/super, for classes and properties) next to the graph, one selection, like the vocabulary views; sub-properties shown in the tree and in the edge tooltip, not as graph lines | strong | 178, 191, 208 |
| 193 | Ontology graph look (Q124): no overlapping nodes in the layered layout, kinds of classes by colour token plus icon or border, edge shapes, legend (split from 129) | cheap | 178 |
| 159 | "Based on" in the class and property forms: a dialog to choose any readable data model, browse its classes as a tree (extensions stay together) or search all models, pick one or more parents; adds the model to what the ontology builds on after one confirmation (Q134, ADR-0032) | strong+review | 137, 136, 178, 129, 208 |
| 209 | Form designer: inherited properties in one closed "More properties" instead of one group per model (Q134; split from 159) | cheap | 159 |
| 208 | Remove the CRM checks (hint badges, hint count, `ontology-checks` endpoint); CRM is treated like any built-on model (human 2026-11-24; amends ADR-0029 § 2, § 7) | strong+review | - |

## RDF everywhere, data format decision, KuR seed and SHACL layout follow-up (done 2026-11-26)
| WP | Title | Tier | Depends |
|---|---|---|---|
| 076 | RDF writer and SHACL report agree with the validator: literals typed by lexical form (integer, gYear, langString; decimal done in WP-161), values typed with their step class, empty values skipped, mandatory field with inner steps needs its own value, inverse step with a literal refused, numeric options normalised; one module of pure value helpers for validator and writer (audit 01 § AUDIT-2, 3, 4, 12, 13, 25; 05 #1, #5) | strong+review | 025 |
| 217 | Decide the data format (Q168) from the spikes 214–216 on one scorecard: own JSON, one format for every kind (JSON-LD or LinkML), or form-only; ADR and package split if adopted | strong | 214, 215, 216 |
| 216 | Spike: form-only approaches (SHACL form renderer `@ulb-darmstadt/shacl-form`, ShEx): coverage of today's record form, mapping to stored JSON, dependencies, CSP and theming (Q168) | strong | - |
| 215 | Spike: LinkML as the one model per resource kind (profile → schema → JSON Schema, SHACL, JSON-LD context), compared with today's artefacts and WP-214 (Q168) | strong | 214 |
| 214 | Spike: fixed-form JSON-LD as stored and exchange format, per resource kind (records, shapes, vocabularies, ontologies): round trip against today's RDF, pyshacl on the stored data, speed, code that would go; report with a recommendation per kind (Q168) | strong | - |
| 218 | KuR seed SHACL in the WP-213 layout (value shapes beside the field's counts), and URI/term fields with parts: a missing own address by obligation, a non-address always a violation (Q171, Q172 b) | strong+review | 213 |
| 213 | Two severity levels (violation, warning) by what is wrong, the same in the record form, the SHACL report and external validators; none blocks (Q56, AUDIT-16; ADR-0010/0017 revised 2026-11-25; split from 076) | strong+review | 076, 205, 217 |
| 205 | A linked list and a section or reference on the same property are qualified together in SHACL, so complete records conform (Q161, found in WP-182) | strong | - |
| 036 | SKOS export (Turtle, JSON-LD) and CSV export | strong+review | 011 |
| 179 | OWL export of an ontology project and release (Turtle, JSON-LD, RDF/XML): classes, properties, union lists, inverses, deprecation, version IRI; round trip through the OWL importer as its test | strong+review | 025, 036 |
| 038 | Public resolver: URI routes, content negotiation for the conserFAIRy namespace (ADR-0020); w3id `conserfairy/*` redirects to `<app>/id/*` (Q3) | strong+review | 012, 036, 047, 179, 212 |
| 047 | RDF download for every project kind and release (SKOS, OWL, SHACL, records) under one URL and file-name scheme (Q151); the RDF of one entry is 212, the package export 194 | strong+review | 025, 036, 179 |
| 212 | RDF of one entry (term, class, property, record), live and per release, shown in technical details; the resolver's target (split from 047) | strong+review | 036, 179, 047 |

## Own and foreign by namespace (done 2026-11-26)
| WP | Title | Tier | Depends |
|---|---|---|---|
| 206 | Own and foreign follow the namespace; every editable data model may build on others and take elements (ADR-0032, closes Q150) | strong+review | - |
| 211 | Owner of a project: the owner's display name in `ProjectOut` (projects list and detail), shown wherever data models are listed ("Based on" model list, release picker), so two copies of one model differ (Q163) | cheap+review | 159 |

## Move to conserFAIRy addresses; Namespaces of any scheme (done 2026-11-26)
| WP | Title | Tier | Depends |
|---|---|---|---|
| 219 | Continue own work at conserFAIRy addresses (import option, backend): every own entry of a continued vocabulary or data model gets a minted notation, the old URI kept as a match (Q177; human 2026-11-26) | strong+review | 221 |
| 221 | One rule for which local ids are full addresses, server and browser (Q180) | strong+review | - |
| 222 | The addresses question in the import dialog, report with old → new and CSV download | strong | 219 |
| 224 | Namespaces of any scheme: keep `tag:`/`urn:` addresses when continuing a file (Q182, human 2026-11-26) | strong+review | 221, 219 |
| 225 | Keep the file's codes when entries move to conserFAIRy addresses; option to use conserFAIRy codes too (Q183 (d), human 2026-11-26) | strong+review | 219, 222 |

## Data model and documentation graphs; Graph navigation (done 2026-11-27, 2026-11-30)
| WP | Title | Tier | Depends |
|---|---|---|---|
| 042 | Graph of a documentation project on one rule for any resource: nodes = resources, lines = every property whose value is a resource (relations, matches, same-as, links to other projects as outer nodes), plain values as leaves of the selected node only; where-used of terms and records (human 2026-11-26); split 2026-11-26: this row is the endpoint | strong+review | 024 |
| 226 | Data model views: table or graph one at a time with the view switch, full width, one selection (replaces the side-by-side of 129; human 2026-11-26) | cheap | – |
| 231 | Graph view of a documentation project: records page switches table / graph, focus moves per click (where-used), leaves of the selected node (split from 042) | strong | 042, 226 |
| 232 | Bad Dürkheim example from the NFDI4Objects knowledge graph: two vocabularies, data model, form, documentation project, `make badduerkheim`, `adopt_projects` (impromptu, human 2026-11-27; done) | strong+review | – |
| 233 | `make dev` stops the backend on Ctrl-C and on a closed terminal (own process group for the Django autoreloader; impromptu, human 2026-11-27; done) | cheap | – |
| 234 | Documentation graph: steps 1 · 2 · 3 · All around the selected record, "whole project" (all records and their links), larger node cap (human 2026-11-27) | strong+review | 042, 231 |
| 235 | Graph side panel (shared): search and everything selectable grouped, opened from the graph toolbar, closes the app sidebar while open; on the documentation graph with hide a class and hide vocabulary terms (human 2026-11-27) | strong | 234 |
| 236 | Data model graph: the side panel of 235 with every class grouped by model (human 2026-11-27) | cheap | 235 |
| 237 | Records page: Table/Graph and actions on the tab row, graph toolbar over the canvas, canvas fills the window (impromptu, human 2026-11-27) | cheap | 235 |
