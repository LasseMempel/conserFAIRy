# WP-026: MVP demo, install docs and the e2e suite

Status: done

Tier: strong   ·   Depends on: WP-021, WP-022, WP-025, WP-071   ·   Size: L (one commit series)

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
1. `make demo`: loads the three seeds (idempotent, public, no owner; slugs per F3) and the example documentation project (§ Example)
   into the dev database; `make demo STACK=1` does the same inside the running Docker stack (seeds per F2). Prints what was loaded and
   the URL to open.
1a. Example data: `fixtures/examples/` (invented, marked as such; `fixtures/seeds/` stays real data only) with the record data as JSON in
   the KuR form's record structure; `manage.py seed_example` creates the public documentation project `kur-example` pinned to
   `kur-form` 0.3 and its records through `RecordService` (validation as in the app; structure errors fail the command). Concept values
   use real terms of the seeded thesaurus where the field is bound to it (damage, treatment, used material, previous storage), Getty AAT
   web addresses for object type and material, own wording only where it shows that feature.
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

## Example (F1): an object biography in archaeological conservation
Invented but realistic; every name, number and site is fictional and the project says so ("Example — invented data"). Record content in
English (F5, G1); conservator "Erika Beispiel" as in `fixtures/build/beispiel-datensatz.ttl`.

**Record 1 — Early medieval disc brooch with garnet inlays** (full biography; fills every section of the KuR form):
- *Object:* gilded copper-alloy disc brooch with garnet cloisonné, iron pin, Ø 34 mm; inventory number `EX-2026-0112`, find number
  `Fd. 112-7` (alternative number); dating "late 6th century AD"; origin "Example site 'Am Kirchberg', grave 112 (female burial)";
  received 2026-02-03 as a soil block from the excavation; current location "Conservation lab, climate cabinet 2".
- *Condition assessment 1 (receipt, 2026-02-04):* soil encrustation, active corrosion with bronze disease (thesaurus), pin broken in two,
  two garnet plates loose; mineralised textile on the reverse; previous storage "excavation, wet soil" (thesaurus); physical condition
  fragile, completeness ~95 %.
- *Examination 1 (2026-02-10):* X-radiography (thesaurus) — cell structure under the garnets, pin repaired in antiquity.
  *Examination 2 (2026-02-18):* X-ray fluorescence analysis (thesaurus) — copper-tin-zinc alloy, fire gilding (mercury detected).
- *Sampling (2026-02-18):* fibre sample `EX-2026-0112-P1` from the textile on the reverse, scalpel removal, for fibre identification
  (result: flax, tabby weave).
- *Conservation concept:* objective "stabilise the corrosion, expose the gilded front, keep the textile remains on the reverse".
  *Intervention (2026-03-02 – 2026-03-20):* mechanical cleaning under the stereo microscope with scalpel (thesaurus tool), corrosion
  inhibition with benzotriazole, consolidation and bonding of the pin with Paraloid B72 3 % in acetone (thesaurus material, with
  concentration), re-fixing of the garnet plates; time required 38 h.
- *Condition assessment 2 (after treatment, 2026-03-21):* stable, no active corrosion.
- *Risk potential:* treated with benzotriazole — wear nitrile gloves.
- *Preventive conservation:* relative humidity below 35 %, 18–20 °C, max. 50 lx; transport lying on a fitted support; monitoring
  2026-06-15: climate values checked, no biological infestation, result "within target values".
- *Administrative:* record `EX-2026-0112-D1`, created 2026-03-21 by Erika Beispiel, language English, licence CC BY 4.0, version 1.

**Record 2 — Glass bead necklace from the same grave** (short record: mandatory fields only, refers to record 1 as related object), so
the demo shows a list with different completeness, hints and the completeness check.

## Tests required
The e2e flows of F4; a backend test that the demo seeding is idempotent (runs the seed commands twice) and that both example records
validate without structure errors against `kur-form` 0.3.

## Out of scope
Production hosting and production ORCID (Q3), legal pages (Q6), new features, a tutorial in the app (backlog).

## Decisions
**Answered (human, 2026-11-10):** F1 the seeds **and** a filled example (§ Example); F3 as proposed; F4 both flows; F5 English docs (the
app stays international, German for the national community); F6 yes. F2 mount `fixtures/` read-only; G1 English (human, 2026-11-10).
- **F2 Seeds in the Docker stack:** the backend container is built from `backend/` only and cannot see `fixtures/`; mount `fixtures/`
  read-only into it (one line in `docker-compose.yml`, image unchanged). *Recommended.* Alternative: build the image from the repository
  root and copy the files in.
- **F3 Seed short names:** `conservation-thesaurus`, `kur-data-model`, `kur-form` (example project: `kur-example`).
- **F4 Extra e2e flows (to 5):** (4) record with a term picked from the thesaurus, completeness check and linked-data download;
  (5) a viewer sees a documentation project read-only (second ORCID test user via `e2e_session`).
- **F5 Language of the docs:** English, naming the German UI strings where the demo uses the German interface.
- **F6 The final review:** after WP-026, one review session over everything since the git tag `reviewed` (WP-028, WP-071 with its
  follow-up, WP-026) with `docs/review-checklist.md`, plus `/security-review` on the same diff; then move the tag.
- **G1 Language of the example records:** English (international demo; the thesaurus terms show their German labels where they have no
  English one). *Recommended.* Alternative: German, matching the KuR community.

## Human steps
Decide F1–F6; an ORCID sandbox client for the demo machine (or reuse the dev one).

## Review
2026-11-10, Claude Opus 5.5 (batch review WP-028, WP-071, WP-026, pre-review fixes; `reviewed..HEAD`, plus `/security-review`).
- `core/permissions.py`: `member` is the caller's own membership only (anonymous → false; superuser without membership → false);
  roles unchanged; covered by `test_member_flag_counts_only_memberships` (list + detail, six actors). `member=True` on create, import and
  derive is right (the caller becomes owner in `ProjectService.create`).
- `seed_example` / `seed_demo`: operator-only management commands; `ProjectService(None)` creates no membership (Q4, as the other seeds);
  the pin goes through `ProfileService(None).pin`, so only a public form can be pinned; one transaction, structure errors fail the command;
  idempotent by slug (an unrelated existing `kur-example` is left alone). Test `tests_demo.py`.
- `docker-compose.yml`: `./fixtures:/fixtures:ro` is read only by the seed commands via `FIXTURES_DIR`; no endpoint reads it.
  The mount is in the base compose file, so production stacks carry it too (harmless, read-only).
- Acceptance: `make test` and `make e2e` (5 flows) pass.
Verdict: **pass**.
