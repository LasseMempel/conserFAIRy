# WP-026: MVP demo, install docs and the e2e suite

Status: draft

Tier: cheap   ·   Depends on: WP-021, WP-022, WP-025, WP-071   ·   Size: M (one commit series)

## Goal
Anyone can install conserFAIRy locally (dev or Docker stack), load the three seeds with one command and run the MVP chain
(vocabulary → data model → form → documentation → download with completeness check) from a written demo script. The e2e suite covers
the chain in 4–5 flows (CI only).

## Read first
`docs/roadmap.md` § MVP; `docs/open-questions.md` Q4, Q17; `README.md`; `Makefile` (`e2e`, `up`, `db-reset`); `docker-compose.yml`;
`backend/core/management/seed.py` and the three `seed_*` commands; `frontend/e2e/setup.spec.ts`; `.env.example`.

## Found while preparing
- Seeds load only through three `manage.py seed_*` commands with free slugs; there is no make target.
- The backend image is built from `backend/`, so `fixtures/seeds/` is not inside the container: the stack cannot seed itself today.
- `README.md` covers dev setup and the Docker stack in short; ORCID registration, site admins (Q4), theme/logos and the recommended form
  (WP-028/071) are documented only in `.env.example` and `docs/design/README.md`.
- e2e has 3 flows (setup wizard, document a record, adapt the form and document with it).

## Tasks
1. `make demo`: loads the three seeds (idempotent, public, no owner; slugs per F3) into the dev database; `make demo STACK=1` does the
   same inside the running Docker stack (seeds per F2). Prints what was loaded and the URL to open.
2. `docs/demo.md`: the demo script, step by step with what to say and what to click (sign in → new documentation project with the
   recommended form → fill a record with a term from the thesaurus → completeness check → download as linked data → publish a version;
   optional expert detour: form designer, vocabulary browser, technical details). Each step names its expected result.
3. `docs/install.md`: requirements; dev setup; Docker stack (`.env`, `make up`); ORCID sandbox app and redirect URI (Q17); site admins
   with `createsuperuser` (Q4); instance theme, brand logos and recommended form (WP-028, WP-071); seeds (`make demo`); backup/restore;
   troubleshooting (ports, ORCID email). `README.md` gets a short "Install" and "Demo" section linking both.
4. e2e: add the flows chosen in F4; keep them CI-only (`make e2e`); shared helpers stay in one spec file or move to `e2e/helpers.ts`.
5. `docs/STATUS.md`, `CHANGELOG.md`; mark the MVP rows as done in `docs/roadmap.md`.

## Acceptance criteria
- On a fresh clone: `make setup && make demo && make dev` lets you follow `docs/demo.md` end to end; running `make demo` twice changes
  nothing.
- `make up && make demo STACK=1` does the same on the Docker stack.
- `make e2e` passes with 4–5 flows; `make test` passes.

## Tests required
The e2e flows of F4; a backend test that the demo seeding is idempotent (runs the seed commands twice).

## Out of scope
Production hosting and production ORCID (Q3), legal pages (Q6), new features, a tutorial in the app (backlog).

## Decisions needed (recommendations first)
- **F1 What `make demo` loads:** the three seeds only; the demo script shows creating the documentation project and a record live.
  *Recommended* — no invented records in the database. Alternative: also an example documentation project with one filled record,
  clearly marked "Example".
- **F2 Seeds in the Docker stack:** mount `fixtures/seeds/` read-only into the backend container (`docker-compose.yml`). *Recommended.*
  Alternative: build the backend image from the repository root and copy the seeds in (bigger image, changed build context).
- **F3 Seed short names:** `conservation-thesaurus`, `kur-data-model`, `kur-form`. *Recommended.* They only appear in the technical
  details; the seeds keep their original web addresses.
- **F4 Extra e2e flows (to 5):** (4) record with a term picked from the thesaurus, completeness check and linked-data download;
  (5) a viewer sees a documentation project read-only (second ORCID test user via `e2e_session`). *Recommended.*
- **F5 Language of the docs:** English (AGENTS.md), with the German UI strings named where the demo shows the German interface.
  *Recommended.*
- **F6 The final review:** after WP-026, one review session over everything since the git tag `reviewed` (WP-028, WP-071 with its
  follow-up, WP-026) with `docs/review-checklist.md`, plus `/security-review` on the same diff; then move the tag. *Recommended.*

## Human steps
Decide F1–F6; an ORCID sandbox client for the demo machine (or reuse the dev one).
