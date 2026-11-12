# WP-106: Release images and the production stack

Status: done

Tier: strong + review (CI credentials, production config)   ·   Depends on: WP-081, WP-105   ·   Size: M

## Goal
Pushing a version tag (`v0.1.0`) builds the backend and web images in GitHub Actions and publishes them to `ghcr.io`; the LEIZA server
runs them with `docker-compose.prod.yml` and a `.env`, without source code or build tools. One instance image (NFDI4Objects theme, LEIZA
and NFDI4Objects logos, prefix `/conserfairy`); generic images come later. Q3.

## Read first
`docs/archive/decided-questions.md § Q3`, `docs/adr/0006-*.md`, `.github/workflows/ci.yml`, `docker-compose.yml`, both Dockerfiles,
`.env.example`, `.gitignore § brand logos`, `docs/design/README.md § Logos and layout`, `docs/install.md`,
`backend/core/management/commands/seed_demo.py`.

## Tasks
1. Logos: drop the `.gitignore` rule for `frontend/src/themes/nfdi4objects/brand/`, commit the four PNGs (permission from LEIZA and
   NFDI4Objects confirmed 2026-11-12; Q3 reverses Q49 C5); update `docs/design/README.md`.
2. `.github/workflows/release.yml`: on tags `v*.*.*` (and `workflow_dispatch` that builds without pushing): run the CI test job first
   (make `ci.yml` callable with `workflow_call`), then build and push `ghcr.io/lassemempel/conserfairy-backend:<version>` and
   `ghcr.io/lassemempel/conserfairy-web:<version>` with `GITHUB_TOKEN` (`packages: write`). Build args for web: `VITE_THEME=nfdi4objects`,
   `VITE_RECOMMENDED_FORM=https://www.w3id.org/conservation/terms/shapes`, `URL_PREFIX=/conserfairy`. Pin actions by version; name them in
   the summary (`docker/login-action`, `docker/setup-buildx-action`, `docker/build-push-action`).
3. Seeds in production: the backend image contains `fixtures/seeds/` (build context = repo root, `backend/Dockerfile` adjusted,
   `.dockerignore` keeps everything else out) and `fixtures/examples/`; `seed_demo` loads all of it, including the invented
   example project (internal demos first, real users later; Q3).
4. `docker-compose.prod.yml`: `image:` with `${CONSERFAIRY_VERSION}` instead of `build:`; `web` published on `127.0.0.1:8080` only
   (closes WP-002 review note 3); no fixtures mount; db without published port; `restart: unless-stopped`; Docker log rotation for every service
   (`json-file`, about 14 days, Q6 P5).
5. `.env.production.example`: every production value for `tools.leiza.de` (`ENVIRONMENT=production`, `DEBUG=False`, `ALLOWED_HOSTS`,
   `CSRF_TRUSTED_ORIGINS`, `CORS_ALLOWED_ORIGINS`, `FRONTEND_BASE_URL=https://tools.leiza.de/conserfairy`, `URL_PREFIX=/conserfairy`,
   `BASE_URI=https://www.w3id.org/conserfairy/`, `ORCID_BASE_DOMAIN=orcid.org`, `CONSERFAIRY_VERSION`), secrets as empty placeholders
   with the command to generate them.
6. `docs/install.md § Production`: server preparation (Debian 13, Docker Engine + Compose plugin from Docker's apt repository), the two
   files to place, first start (`docker compose -f docker-compose.prod.yml pull && … up -d`, `seed_demo`), Apache snippet
   (proxy to `127.0.0.1:8080`, `X-Forwarded-Proto https`, 50 MB body limit, `/conserFAIRy` → `/conserfairy` redirect, `/admin/` VPN only),
   firewall (443 in; HTTPS out to `orcid.org`, `ghcr.io`, vocabulary sources), production ORCID client (redirect URI
   `https://tools.leiza.de/conserfairy/accounts/orcid/login/callback/`), first site admin (WP-107), update procedure (backup → new version
   in `.env` → pull → up -d), backups (`pg_dump`, not a copy of the running volume; keep `.env`).
7. `docs/STATUS.md`, `README.md` (link to the production section).

## Acceptance criteria
- `workflow_dispatch` run builds both images green (no push); `actionlint`-clean is not required (no new tool).
- Locally: images built with the release build args + `docker-compose.prod.yml` + a filled `.env.production.example` start; the app answers
  at `http://localhost:8080/conserfairy/` (with `ENVIRONMENT=development` for plain http), `seed_demo` loads the seeds and the example
  project from the image (no fixtures mount).
- `docker compose -f docker-compose.prod.yml config` shows no `build:` and port `127.0.0.1:8080`.
- No secret in any image (`docker history`, `env` check noted in the summary).

## Tests required
`seed_demo` reads `FIXTURES_DIR` from the image path (existing seed tests stay green). Workflow and compose are checked by the commands above.

## Out of scope
Pushing a tag or making the packages public (human), the resolver (WP-038), generic/neutral images, automatic updates (Watchtower).

## Review focus
Workflow permissions minimal (`contents: read`, `packages: write` only in the push job), no secrets in build args or logs, tests gate the
push, port binding, `.env.production.example` contains no real secrets.

## Human steps
After the first release, set both ghcr packages to public; push the tag `v0.1.0` (upstream, AGENTS.md); register
the production ORCID client at orcid.org; send the admin `docker-compose.prod.yml`, `.env.production.example` and the install section.

## Review
2026-11-12 · Claude Opus 5.5 (batch H) · `make test` green.
- Backend image built locally from the repo root: no `.env*` or SQLite files, no secret in `env` or `docker history`; `/fixtures`
  holds `seeds` and `examples` only (`Dockerfile.dockerignore`).
- `release.yml`: workflow `contents: read`; `packages: write` only in the `images` job, which pushes only on a `v*` tag; the tests
  (`ci.yml` via `workflow_call`) gate it; build args carry no secrets. Actions are pinned by major version tag (as in `ci.yml`), not by
  commit SHA; acceptable for now.
- `docker-compose.prod.yml`: images only, `web` on `127.0.0.1:8080`, db unpublished, log rotation (Q84 open, size-based).
  `.env.production.example` has empty secrets only.
- Note (no change): `test_seed_demo_without_fixtures_in_the_fixtures_dir_fails` accepts `CommandError` or `FileNotFoundError`, so it
  only shows that the command fails, not that the message is clear.
- Not checked by the reviewer: the `workflow_dispatch` run on GitHub (needs a push, human).

Verdict: **pass**.
