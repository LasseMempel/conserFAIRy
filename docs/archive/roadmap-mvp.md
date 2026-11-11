# Roadmap archive: MVP phases 0–2 (done)

Rows stay here so `make next` can check dependencies. Do not read unless a package cites one of these rows.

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
| 073 | App frame: tools.LEIZA header (host left, department right), light/dark switch that follows the system, credits footer (license, LEIZA, authors, Impressum/Datenschutz links), LEIZA logo red, service line removed (Q52) | cheap | 028, 071 |
