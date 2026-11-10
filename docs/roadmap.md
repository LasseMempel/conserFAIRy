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

## MVP · Phase 0 — Baseline
| WP | Title | Tier | Depends |
|---|---|---|---|
| 001 | Baseline: `make test` green, GitHub Actions CI, Vite `/api` proxy, cleanup, vitest + Testing Library | cheap | – |
| 002 | PostgreSQL + Docker Compose (dev and prod profile), CI on PostgreSQL, backup target | strong+review | 001 |
| 003 | OpenAPI → generated TypeScript client, i18n (de/en) skeleton, ESLint security rules, frontend test conventions | cheap | 001 |
| 004 | Auth client generated from the allauth OpenAPI spec; ORCID email optional (Q7) | strong+review | 003, 005 |
| 005 | Custom user model with `orcid`/`display_name` filled from the ORCID login (Q22) | strong+review | 010 |

## MVP · Phase 1 — Backend core
| WP | Title | Tier | Depends |
|---|---|---|---|
| 010 | `Project`, `Membership`, permission module, project API, role tests | strong+review | 002 |
| 011 | `Resource`, `ResourceLink`, Pydantic models + `PropertyRegistry`, `GraphService`, `ResourceService`; spike with the conservation thesaurus | strong | 010 |
| 012 | Notation generator, URI builder (`BASE_URI`) | cheap | 011 |
| 013 | `Release`: snapshot service, automatic base release, pin API | strong | 011, 027 |
| 027 | Project modes (`new`/`frozen`/`continued`/`reused`), stored namespace and project URI, per-resource URIs, `ConceptScheme` model + scheme API, `replaced_by` as reference (ADR-0020; numbered 027 because 010–019 are taken) | strong | 012 |
| 014 | RDF vocabulary import in modes `frozen`/`continued` (safe parser, one scheme per file, deprecations, import report, license warning), seed command for the thesaurus | strong+review | 012, 013, 027 |
| 015 | Ontology import from local RDF in modes `frozen`/`continued`/`reused` (classes, properties, domain/range, hierarchy, import report, base release), seed command for `kur-ontologie` | strong+review | 014 |
| 016 | Profile projects (`Profile` model, derive, pin) + SHACL profile import (`kur-shapes`) with import report | strong+review | 015 |
| 017 | Profile → structure/conformance JSON Schema + UI schema; SHACL profile export (round trip) | strong | 016 |
| 018 | `VocabularySource` + `internal` adapter + picker API (`search`, `roots/children`, `ancestors`, `get`) | strong | 014 |
| 019 | **Spike** (early, parallel): form renderer RJSF vs own, with a fixture schema (nested, repeatable, reference, picker slot) | strong | 003 |

## MVP · Phase 2 — Frontend and end-to-end
| WP | Title | Tier | Depends |
|---|---|---|---|
| 020 | App shell: project list/create, project page with tabs, upload dialogs and three-file setup (SKOS + OWL + SHACL) with import reports; Playwright set up with the first e2e flow (upload) | strong+review | 004, 010, 014, 015, 016 |
| 021 | Read-only browsers: vocabulary table + lazy tree, concept scheme panel, ontology class tree + property list, element detail panel | cheap | 020, 018 |
| 022 | Profile editor (field table: obligation, repeatable, order, group, widget, binding), release profile, derive copy | strong | 017, 018, 020, 069 |
| 023 | `VocabularyPicker`: search, lazy tree, path, branch restriction, manual URI entry, free text | strong | 018, 019, 020 |
| 046 | KuR seed with four obligation levels from the original metadata scheme (`fixtures/build/scheme.ttl`) | cheap | 016 |
| 024 | Documentation project: pin profile, record list (with issue badges) and generated form with obligation filter, reference identifiers with suggestions, three-way merge on conflicts; save with warnings (ADR-0017) | strong | 012, 017, 019, 023, 046 |
| 025 | Record export (Turtle/JSON-LD, CRM appellation rule), pyshacl report against the profile's shapes; download of releases | strong | 017, 024 |
| 069 | Input types from the profile: date picker, yes/no (`xsd:boolean` + `dash:BooleanSelectEditor`), option lists with labels (`sh:in`), radio groups; KuR seed from the `type` column of `fixtures/build/conceptsData.csv` (Q46) | strong+review | 024, 046 |
| 071 | UX pass (ADR-0023): plain language on tier-1 screens, technical details on demand, glossary de/en, one main action per page; sketch page first (Q48) | strong | 022, 069, 070 |
| 026 | MVP demo: scripted end-to-end run with the three seeds and a filled example documentation project (`make demo`), install docs (incl. site admins via `createsuperuser`, Q4), e2e suite completed (5 flows, CI only) | strong | 021, 022, 025, 071 |
| 070 | Record IRI input checks: bad concept/reference IRIs are structure errors, `uri` fields warn; pg_trgm SQL status (Q45) | strong+review | 024, 025 |
| 057 | Test workflow: e2e against its own throw-away database (created and migrated per run, never the dev database), `make e2e` and CI unchanged otherwise (human, 2026-11-10: next batch) | cheap | 020 |
| 028 | Instance theme: corporate design as a CSS-variable theme (colors, fonts, radius, logo) on top of the shadcn tokens in `src/index.css`; configurable per instance, neutral default for other installations (open source); tokens for this instance in `docs/design/README.md` | cheap | 020 |
| 072 | Same URIs in several projects: warning on import/create (no refusal, URIs prove no authorship), safe link resolution (private copies never break or receive links), seeds skip by URI (Q51) | strong+review | 014, 015, 016, 027 |
| 073 | App frame: tools.LEIZA header (host left, department right), light/dark switch that follows the system, credits footer (license, LEIZA, authors, Impressum/Datenschutz links), LEIZA logo red, service line removed (Q52) | cheap | 028, 071 |

## Post-MVP · Phase 3 — Native vocabularies (to ~May 2027)
| WP | Title | Tier | Depends |
|---|---|---|---|
| 030 | Vocabulary CSV import into native projects, staging state, validation report (ADR-0007) | strong+review | 012, 013 |
| 031 | Vocabulary validation report endpoint (duplicates, parents, cycles, orphans) | cheap | 011 |
| 032 | Concept table editing: column picker by namespace, language switch + second language column, filters (ADR-0012) | cheap | 021 |
| 033 | Tree editing: "move to…" dialog, drag & drop | strong | 032 |
| 034 | Sunburst view | cheap | 021 |
| 035 | Concept detail view (routed) with properties and derived `narrower` list | cheap | 021 |
| 036 | SKOS export (Turtle, JSON-LD) and CSV export | cheap | 011 |
| 037 | Deprecation workflow (UI + API; replacement internal or external URI) | cheap | 013 |
| 038 | Public resolver: URI routes, content negotiation for the conserFAIRy namespace (ADR-0020) | strong | 012, 036 |
| 039 | Vocabulary import in mode `reused` (re-mint notations, new scheme URI, `exactMatch`; conserFAIRy or own namespace) | strong+review | 014, 030 |
| 040 | Concept scheme / project metadata editor (view + edit via the `ConceptScheme` model) and RDF header generation (ADR-0011) | cheap | 027, 036 |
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
| 053 | Ontology extension (own subclasses/properties, hide/relabel in profile) | strong | 022, 051 |
| 054 | Ontology graph view (React Flow), edit relations of own extension elements | strong | 021, 053 |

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

## Phase 6 — Hardening (to end 2027)
Docs, accessibility, import tutorial, legal pages, performance with a large vocabulary, backup/restore drill, security review, Oxigraph read model.

## Backlog
Polyhierarchy, import column-mapping wizard, NER from text, SkoHub export, more tree visualizations, ORCID profile data,
further adapters (Wikidata, GND), owner-registered sources, real-time co-editing (not planned),
URI-pattern dialog for new elements (ADR-0020), writing back to DANTE through its ingestion API with a user's key (needs its own ADR; Q21),
welcome area for visitors and an interactive tutorial that guides new users through documenting, defining a form and the
vocabularies (inclusion; human, 2026-11-10), documentation package upload (one zip with vocabularies, ontology and profile in one transaction; dropped from the MVP 2026-11-10, Q35),
**FrankenOnt**: load an existing ontology (e.g. CIDOC CRM, uploaded or via WP-067) side by side with the own ontology project and drag & drop
classes and properties into it (reused elements keep their canonical URIs, ADR-0020; counterpart of Frankenvok, WP-065; builds on WP-053/054).
