# Roadmap

Replanned 2026-11-06: **MVP first.** The MVP proves the core chain with the real seed data in `fixtures/seeds/`:
import vocabulary → import ontology → create profile → document records with generated forms → export with SHACL report.
Vocabulary editing, collaboration and external sources follow after the MVP.

Targets: MVP running locally (Docker Compose) by ~March 2027; prototype with native vocabulary editing by May 2027; final delivery end of 2027.

**Delegation.** A package is delegable only if its file in `docs/work-packages/` has `Status: ready` and its dependencies are `done`
(`make next`). Rows without a file are outlines. `ready` is set by the human, or by an agent the human told to (AGENTS.md § Batch cycle). Dependencies are listed here **and** in the package file;
`make next` fails if they differ.

**Tier** = model class. `cheap` = clear spec, local change. `strong` = multi-file design or tricky logic.
`review` = after implementation, a stronger model or a human runs `docs/review-checklist.md` before `done`.

## Order of the next batches (human, 2026-11-12)
Replaces the order notes in the sections below. Editing comes before audit C/D and organisations.
1. **B′ (before go-live):** 077, 080, 078; 108 once the data protection officer has approved.
2. **Editing 1:** 111, 040, 094, 112 (094 and 112 need Q55).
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


Phases 0–2 are done (2026-11-10); their rows are in `docs/archive/roadmap-mvp.md`.

| WP | Title | Tier | Depends |
|---|---|---|---|
| 072 | Same URIs in several projects: warning on import/create (no refusal, URIs prove no authorship), safe link resolution (private copies never break or receive links), seeds skip by URI (Q51); deleting a project or resource that other projects link to (audit AUDIT-8) | strong+review | 014, 015, 016, 027 |
| 074 | Browser copies keep their base version: form designer revision, draft base and merge on restore, merge units from the schema, form refresh after a re-pin (ADR-0024; audit AUDIT-20–24) | strong | 022, 024 |
| 075 | Record writes and pin under one project lock; record type follows the pin; resources API refuses documentation projects (ADR-0024; audit AUDIT-5–7; Q57) | strong+review | 024 |

## Audit 2026-11 follow-ups
Every finding of `docs/audit/2026-11/` is one of these rows, an open question, or listed as "no action" in the audit README
(§ Where each finding went). A package cites the audit sections it needs; nobody reads the audit as a whole. A finding with a
reproducing test is fixed when its `AUDIT-n` marker (`core/tests_audit.py`, `src/test/audit.test.tsx`) is removed and the test passes.
Batch A is WP-072, 074, 075 (above). Order: § Order of the next batches.

| WP | Title | Tier | Depends |
|---|---|---|---|
| 076 | RDF writer and SHACL report agree with the validator: literals typed by lexical form (decimal, integer, gYear, langString), values typed with their step class, empty values skipped, mandatory field with inner steps needs its own value, inverse step with a literal refused, numeric options normalised, severity of value problems in optional fields; one module of pure value helpers for validator and writer (audit 01 § AUDIT-1, 2, 3, 4, 12, 13, 16, 25; 05 #1, #5; Q56, amends ADR-0010) | strong+review | 025 |
| 077 | Importer hardening: readable 422 for deeply nested JSON-LD and recursive `sh:in` lists, root class must be an IRI, bidirectional and zero-width characters in labels (audit 01 § AUDIT-9, 10, 11; 02 § S-12) | strong+review | 014, 016 |
| 078 | Error codes: services return code + parameters, the UI translates (de + en), raw text only in "Technical details"; import dialogs: `accept` on file inputs, what kind of file and where it comes from, license "unknown" translated; version format hint in "Publish version" (needs ADR-0025, to draft with this package; audit 03 § W-3, W-4, W-13) | strong+review | 014, 016, 020 |
| 079 | Project metadata: shapes ETag follows title and license; what owners may change on a frozen project (audit 01 § AUDIT-14, AUDIT-26; Q54) | strong+review | 016 |
| 080 | Server limits: upload size and explicit Gunicorn timeout, import throttle per user, maximum for `limit`, project-wide SHACL report and exports cached per revision and throttled for anonymous (audit 02 § S-2, S-3, S-7; Q58) | strong+review | 025 |
| 081 | Deployment hardening: placeholder secret key refused whenever `DEBUG` is off, `check --deploy` in the entrypoint, Content-Security-Policy, `/admin/` not public, headless spec only in `DEBUG` (audit 02 § S-4, S-6, S-11) | strong+review | 002 |
| 082 | Delete a wrongly imported frozen or continued project while nothing uses its releases (audit 01 § Q-A; Q53) | strong+review | 013 |
| 083 | Workflow: apply `docs/audit/2026-11/04-workflow-proposal.patch` (size cap, seams section, tier by path, open review notes become rows, checks in `wp_status.py`) and the model-per-tier table (audit 04) | cheap | – |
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
| 094 | Adding fields in the form designer from the data model's classes and properties; until then an explaining line (audit 03 § W-1; Q55; split before approval) | strong+review | 022 |

## Production deployment (Q3, 2026-11-12)
The app at `https://tools.leiza.de/conserfairy/` behind the LEIZA Apache, images from ghcr.io. Batch H = 081 (row above), 105, 106, 107 (done); 108 waits for the data protection officer.

| WP | Title | Tier | Depends |
|---|---|---|---|
| 105 | The app under a path prefix (`URL_PREFIX=/conserfairy`): SPA, API, allauth/ORCID callback, admin, static, cookie paths and names | strong+review | 002, 004 |
| 106 | Release images built by GitHub Actions on version tags (ghcr.io), `docker-compose.prod.yml`, `.env.production.example`, seeds in the image, logos committed, production install docs | strong+review | 081, 105 |
| 107 | `make_site_admin <orcid>` management command (promote, revoke, never the last superuser) | strong+review | 005 |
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
| 045 | Member management UI: list, add by ORCID iD, change role, remove (owner only; last-owner rule from the API) | cheap | 020 |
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

## URIs, versions and organisations (ADR-0025, ADR-0026; proposed 2026-11-12)
One defining project per conserFAIRy URI, releases as versions with opt-in upgrades, organisations with their own namespace.
Batches: E = 095–097, F = 098–100 (done), G = 101–102; 110 after F. Order: § Order of the next batches.

| WP | Title | Tier | Depends |
|---|---|---|---|
| 095 | Version IRIs for releases (platform computed, foreign from `owl:versionIRI`); `imports` points to one release per project | strong | 013, 015, 016 |
| 096 | A conserFAIRy URI is defined by one project: imports refuse kept platform URIs, reused ontology elements reference a release, links resolve to the defining project | strong+review | 072, 095 |
| 097 | Other projects see a vocabulary's released concepts only; unpublished vocabularies not offered | strong | 018, 023 |
| 098 | Newer edition of a frozen import as a new release of the same project (diff report, removed → deprecated; Q51) | strong+review | 014, 015, 095 |
| 099 | Profile on a newer data model release (compatibility report; Q80 compare by URI) | strong | 022, 095 |
| 100 | Documentation on a newer form release where paths stayed the same (dry-run report; first answer to Q43) | strong | 024, 075 |
| 110 | Reusing ontology on a newer base release (compatibility report, reused copies updated; split from 099) | strong | 099 |
| 101 | Organisations created by site admins, members by ORCID iD, memberships with `source` (federation later) | strong+review | 010, 045 |
| 102 | Projects in an organisation's namespace (`BASE_URI/segment/slug/`), organisation admins as owners | strong+review | 096, 101 |
| 103 | BACKLOG: organisations as record values: source of registered organisations, ROR/Wikidata lookup (outbound) | strong+review | 101 |
| 104 | BACKLOG: federated academic login (NFDI AAI / DFN-AAI) as a second login; `federation` memberships from claims | strong+review | 101 |

## Phase 6 — Hardening (to end 2027)
Docs, accessibility, import tutorial, legal pages, performance with a large vocabulary, backup/restore drill, security review, Oxigraph read model.

## Backlog
Polyhierarchy, SkoHub export, more tree visualizations, ORCID profile data,
further adapters (Wikidata, GND), owner-registered sources, real-time co-editing (not planned),
URI-pattern dialog for new elements (ADR-0020), writing back to DANTE through its ingestion API with a user's key (needs its own ADR; Q21),
welcome area for visitors and an interactive tutorial that guides new users through documenting, defining a form and the
vocabularies (inclusion; human, 2026-11-10), documentation package upload (one zip with vocabularies, ontology and profile in one transaction; dropped from the MVP 2026-11-10, Q35),
**FrankenOnt**: load an existing ontology (e.g. CIDOC CRM, uploaded or via WP-067) side by side with the own ontology project and drag & drop
classes and properties into it (reused elements keep their canonical URIs, ADR-0020; counterpart of Frankenvok, WP-065; builds on WP-053/054).

**Semantic enrichment** (human, 2026-11-11; open questions Q60–Q67; order: record import → rules → extraction):
- **Record import**: records from RDF (validated against the pinned shapes) and from CSV/TSV with a column-mapping wizard onto profile
  field paths (the WP-041 template is the identity mapping); values reconciled against the bound vocabularies, free text per ADR-0021;
  staged like WP-043, warnings per ADR-0017.
- **Text extraction** (NER, entity linking, relation extraction into nested records): the profile's JSON Schema is the extraction
  target, help texts are the field instructions, bindings give the linking candidates. Results are proposals a human accepts, never
  direct writes (Q62). Users plug in an OpenAI-compatible endpoint with their own token (Q61); local models through the same interface
  (e.g. Ollama, vLLM); transformers.js with domain models in the browser for single-record assistance (data stays on the device),
  not for bulk.
- **Inference rules**: SHACL-AF rules (`sh:TripleRule`, `sh:SPARQLRule`; pyshacl `advanced=True`) shipped in the profile's SHACL file,
  plus checks as `sh:sparql` constraints (warn only, ADR-0010). Generic rules driven by typed concept relations in the vocabulary, e.g.
  treatment concept → condition / damage phenomenon it addresses ("cleaned ⇒ was soiled before"; Q65). Inferred facts derived per
  revision, never stored as user data (Q63); rules run in memory on a bounded graph with a timeout.
- **Machine provenance**: every inferred or AI-proposed value carries a W3C Web Annotation with a machine agent as creator
  (`prov:SoftwareAgent` / `as:Application`, model or rule, time, confidence, source passage via `oa:TextQuoteSelector`); acceptance by
  a person keeps the machine agent as generator (Q67).
- **Internal data and export variants**: private projects may hold sensitive data; fields (profile) or records marked internal are left
  out of the public export variant, the public view, and anything sent to an AI endpoint (Q60).
- **LIDO export**: LIDO 1.1 XML (XSD-validated) from records via a CRM → LIDO mapping, selectable LIDO profiles, a conservation
  subprofile derived from the KuR ontology once it is stable; spike first: map `fixtures/examples/kur-example.json` by hand and list the
  gaps (Q66). Depends on the internal-data variants.

**Places, images and vision** (human, 2026-11-11; open questions Q68–Q73):
- **Places and maps**: OpenStreetMap data with MapLibre GL or Leaflet (no Google Maps: terms and consent); places as CRM `E53 Place`
  with WKT via `P168`, GeoSPARQL (`geo:hasGeometry`/`geo:asWKT`) in exports; named places linked to GeoNames, Wikidata, Getty TGN
  (WP-061), GND; a place picker = vocabulary picker with a geo source and a map. Sensitive locations (depots, find spots) coarsened or
  left out in public exports (Q60, Q68).
- **Images**: phase 1 linked image URIs and consumed IIIF manifests/canvases shown in an IIIF viewer (Mirador, Tify, OpenSeadragon);
  phase 2 own uploads in S3-compatible storage with an optional own IIIF image server (Cantaloupe or IIPImage) as a Compose service
  (tier `review`: image parsing, size, EXIF/GPS stripping, rights per image). Concept images (`schema:image`/`foaf:depiction`) use the
  same path (Q69).
- **Image regions and vision models**: regions as Web Annotations on IIIF canvases (`FragmentSelector`/`SvgSelector`), one model with
  machine provenance (Q67); click-to-segment with Segment Anything in the browser (transformers.js, SlimSAM); labels and descriptions
  from a vision model behind the OpenAI-compatible endpoint (Q61); results are proposals by a machine agent (Q70).
- **Damage mapping**: conservators draw areas on an object image and type each with a damage phenomenon concept (vocabulary,
  `kur:Schaden`); combines images, regions, vocabulary and segmentation. The human-made areas are later training data for
  domain-specific detection models (Q70).
- **Object timeline**: the life of an object as a timeline of events, interventions and condition states (event-centric CRM; built
  from records, no new data).
- **Voice input at the workbench**: dictation (Whisper; in the browser via transformers.js, or the OpenAI-compatible endpoint) feeding
  the text extraction; audio is not stored (Q71).
- **Semantic search**: embeddings for records and concepts (pgvector, new dependency), search by meaning next to pg_trgm; later
  questions in natural language over a project, answered through safe query builders, never by running generated SPARQL (ADR-0018; Q72).
- **Reconciliation API**: the W3C Entity Reconciliation API for public vocabularies, so OpenRefine and other tools can link to our
  concepts; also usable by our own CSV import (Q73).
- Not planned (human, 2026-11-11): 3D models, RTI and multispectral imaging, analysis data (XRF spectra), environmental sensor time
  series; data volumes beyond what the app can handle.

