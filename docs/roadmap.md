# Roadmap

Goal: a prototype that covers vocabularies → ontology → generated forms → records → export by roughly May 2027,
final delivery end of 2027. Order is by dependency; the vocabulary slice must be usable before the ontology slice starts.

**Delegation.** A package is delegable only if its file in `docs/work-packages/` has `Status: ready` and its dependencies are `done`
(`make next` shows this). Rows without a file are outlines. Only the human sets `ready`.

**Tier** = model class per package. `cheap` = clear spec, local change (e.g. DeepSeek Flash / GLM Flash).
`strong` = multi-file design or tricky logic (e.g. GLM 5.3 / Qwen 397B). `review` = stronger model or human reviews the result
(auth, permissions, parsers, settings). A package may carry `strong+review`.

## Phase 0 — Baseline (weeks 1–3)
| WP | Title | Tier | Depends |
|---|---|---|---|
| 001 | Baseline: `make test` green, Vite `/api` proxy, scaffold cleanup, vitest + Testing Library, fixtures | cheap | – |
| 002 | PostgreSQL + Docker Compose (dev and prod profile), `.env.example`, backup target | strong+review | 001 |
| 003 | OpenAPI → generated TypeScript client, i18n (de/en) skeleton, frontend test conventions | cheap | 001 |

## Phase 1 — Core and vocabularies (to ~Feb 2027)
| WP | Title | Tier | Depends |
|---|---|---|---|
| 010 | `Project`, `Membership`, permission module, project API, role tests | strong+review | 002 |
| 011 | `Resource`, `ResourceLink`, Pydantic validation per type, CRUD API; spike with `scheme.ttl` (1021 concepts) | strong | 010 |
| 012 | Notation generator, URI builder (`BASE_URI`), slug rules | cheap | 011 |
| 013 | Vocabulary CSV import into native projects with validation report (ADR-0007) | strong+review | 011 |
| 014 | Vocabulary validation service (duplicates, parents, cycles, orphans) | cheap | 011 |
| 015 | Concept table view: property registry, column picker by namespace, language switch + second language column, filters, search (ADR-0012) | cheap | 011, 003 |
| 016 | Tree view (indented, virtualized, lazy branches, "move to…" dialog, drag & drop) | strong | 015 |
| 017 | Sunburst (3 rings, click drills down) | cheap | 016 |
| 018 | Concept detail view (routed): properties, derived `narrower` list, threads and suggestions; opened from table, tree and sunburst | cheap | 015 |
| 019 | SKOS export (Turtle, JSON-LD) and CSV export | cheap | 011 |
| 020 | `Annotation`: comment threads (replies), API and UI | strong+review | 010, 011 |
| 021 | Change suggestions (patch, accept/reject closes thread) | strong+review | 020 |
| 051 | Discussion view: project-wide threads by latest activity, open/closed filter, close/reopen incl. whole thread (ADR-0013) | cheap | 020, 021 |
| 052 | Ontology graph view (React Flow): select class/property → detail panel (labels, definition), move relation source/target for own extension elements only, neighborhood focus + search | strong | 031, 044 |
| 022 | Releases (snapshot) and deprecation | strong | 011 |
| 023 | Public resolver: URI routes, content negotiation (HTML/Turtle/JSON-LD) for native projects | strong | 012, 019 |
| 024 | RDF import (Turtle/JSON-LD): into native projects (re-mint URIs, add `exactMatch`) and as `uploaded` projects (read-only, license/provenance asked in dialog; bulk flow with notation mapping preview, ADR-0002/0009) | strong+review | 013, 019 |

## Phase 2 — Ontology and forms = prototype (to ~May 2027)
| WP | Title | Tier | Depends |
|---|---|---|---|
| 030 | Ontology import from local RDF file (Turtle/RDF-XML/JSON-LD → Resources, import report), seed fixtures `kur-core` and CRM, `imports` between ontology projects (ADR-0014) | strong | 011 |
| 031 | Ontology view: class tree + property list (read-only), graph overview later | cheap | 030 |
| 032 | `Profile` model (field config incl. vocabulary bindings, ADR-0008); derive JSON Schema, UI schema, CSV template (check LinkML, Q9); KuR standard profile seeded from the KuR CSV | strong | 030, 022 |
| 038 | `VocabularySource` registry, adapter interface, `internal` adapter, API (`search`, `roots/children`, `ancestors`, `get`) | strong | 011, 022 |
| 033 | **Spike**: nested form rendering (RJSF vs own), reference picker, first picker prototype | strong | 032 |
| 039 | `VocabularyPicker` component: search, lazy tree, path display, branch restriction, manual URI entry | strong | 038, 033 |
| 034 | Documentation project and records: CRUD with generated forms | strong | 033, 039 |
| 035 | Record validation (ajv + backend) and SHACL derivation | strong | 034 |
| 036 | Record export: CSV and CIDOC-aligned RDF | strong | 034 |
| 037 | Graph view of a record project (React Flow) | cheap | 034 |

## Phase 3 — External sources, ontology collaboration (to ~Aug 2027)
| WP | Title | Tier | Depends |
|---|---|---|---|
| 040 | `jskos` adapter (DANTE), source admin UI; shared with Frankenvok | strong+review | 038 |
| 041 | `sparql` adapter for Getty (AAT/TGN/ULAN), latency spike, caching (Q10) | strong+review | 038 |
| 042 | Provenance and license UI: project license, provenance list, publish gate with owner confirmation, attribution in exports (ADR-0009) | cheap | 024 |
| 045 | BACKLOG (nice-to-have): SSSOM TSV export of exactMatch/closeMatch, match suggestions when creating concepts | cheap | 024, 038 |
| 047 | Staged table import: invalid rows in table view with cell errors, blocking first commit, re-mint all notations | strong | 013 |
| 048 | Derive flow: "reuse and extend foreign vocabulary" checkbox, source = upload or remote adapter, scope selection (scheme/branches), new notations + exactMatch + provenance entry | strong+review | 024, 038 |
| 049 | Profile editor seed import, SHACL generator from profile (ADR-0010), validation report | strong | 030s |
| 050 | Project metadata tab and RDF header generation (ADR-0011) | cheap | 019 |
| 053 | BACKLOG: remote ontology source adapter (TS4NFDI / OLS API) | strong | 030, 038 |
| 054 | BACKLOG: `dcat:Dataset` export of documentation projects (after Q15) | cheap | 050 |
| 046 | Bindings editor + vocabulary overview in project settings (binding_overrides, kind/license/reachability per source) | cheap | 036, 038 |
| 043 | Frankenvok: side-by-side trees, derive native copy with `exactMatch` | strong | 040, 016 |
| 044 | Ontology extension (own subclasses/properties, hide/relabel in profile), reuse of comments/suggestions | strong | 021, 032 |

Later in the phase: Oxigraph + SPARQL over projects.

## Phase 4 — Hardening (to end 2027)
Docs, accessibility, import tutorial, legal pages, performance with a large vocabulary, backup/restore drill, security review.

## Backlog
Polyhierarchy (preferred parent), import column-mapping wizard, process extraction/NER from text (AI feature), SkoHub export,
more tree visualizations, ORCID profile data, further adapters (Wikidata, GND, TS4NFDI), project-owner-registered sources,
real-time co-editing (not planned).
