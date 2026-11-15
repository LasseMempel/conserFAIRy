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
