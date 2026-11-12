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

## Production deployment (Q3, 2026-11-12)

| WP | Title | Tier | Depends |
|---|---|---|---|
| 105 | The app under a path prefix (`URL_PREFIX=/conserfairy`): SPA, API, allauth/ORCID callback, admin, static, cookie paths and names | strong+review | 002, 004 |
| 106 | Release images built by GitHub Actions on version tags (ghcr.io), `docker-compose.prod.yml`, `.env.production.example`, seeds in the image, logos committed, production install docs | strong+review | 081, 105 |
| 107 | `make_site_admin <orcid>` management command (promote, revoke, never the last superuser) | strong+review | 005 |

## Post-MVP · Phase 3 — Native vocabularies (to ~May 2027)

| WP | Title | Tier | Depends |
|---|---|---|---|
| 045 | Member management UI: list, add by ORCID iD, change role, remove (owner only; last-owner rule from the API) | cheap | 020 |

## URIs, versions and organisations (ADR-0025, ADR-0026; proposed 2026-11-12)

| WP | Title | Tier | Depends |
|---|---|---|---|
| 095 | Version IRIs for releases (platform computed, foreign from `owl:versionIRI`); `imports` points to one release per project | strong | 013, 015, 016 |
| 096 | A conserFAIRy URI is defined by one project: imports refuse kept platform URIs, reused ontology elements reference a release, links resolve to the defining project | strong+review | 072, 095 |
| 097 | Other projects see a vocabulary's released concepts only; unpublished vocabularies not offered | strong | 018, 023 |
| 098 | Newer edition of a frozen import as a new release of the same project (diff report, removed → deprecated; Q51) | strong+review | 014, 015, 095 |
| 099 | Profile on a newer data model release (compatibility report; Q80 compare by URI) | strong | 022, 095 |
| 100 | Documentation on a newer form release where paths stayed the same (dry-run report; first answer to Q43) | strong | 024, 075 |
