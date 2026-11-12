# conserFAIRy

[![ci](https://github.com/LasseMempel/conserFAIRy/actions/workflows/ci.yml/badge.svg)](https://github.com/LasseMempel/conserFAIRy/actions/workflows/ci.yml)

Academic web application for FAIR data management with ORCID-based
authentication.

- **Frontend**: React 19 + TypeScript + Vite + shadcn/ui (`frontend/`)
- **Backend**: Django 6 + django-allauth (headless ORCID login) + Django Ninja
  (`backend/`)

## Install and demo

- **`docs/install.md`**: dev setup, Docker stack, ORCID sign-in, site admins, this installation's theme and recommended form;
  [§ Production](docs/install.md#production-httpstoolsleizadeconserfairy) for the server (released images, Apache, updates, backups).
- **`docs/demo.md`**: a 25-minute demo script; `make demo` loads the seeds and an invented, fully filled example documentation.

## Quick start

From the repository root, use the `Makefile` to orchestrate both subprojects
(requires `make`, standard on Linux/macOS):

Requirements: `uv`, `npm`, Docker (PostgreSQL runs in Docker Compose; `make db` starts only the database).

```bash
make setup     # start PostgreSQL, install backend + frontend dependencies, git hooks
make dev       # start backend + frontend dev servers together
make test      # run the full backend + frontend test suites
make demo      # load the seeds and the example project (STACK=1: into the Docker stack)
make clean     # remove generated artifacts
```

### Full stack with Docker

```bash
cp .env.example .env
docker compose up --build      # or: make up / make down / make logs
```

The app runs on http://localhost:8080 (nginx serves the SPA and proxies `/api`, `/_allauth`, `/accounts`,
`/admin`, `/static` to Django). `make backup` writes a `pg_dump` to `backups/`; `make restore FILE=…` loads it.
With `ENVIRONMENT=production` the stack expects a TLS-terminating reverse proxy in front (Secure cookies, HSTS, SSL redirect).

The same operations are available as per-subproject scripts:

| Action  | Backend                    | Frontend                    |
| ------- | -------------------------- | --------------------------- |
| Setup   | `backend/scripts/setup.sh` | `frontend/scripts/setup.sh` |
| Test    | `backend/scripts/test.sh`  | `frontend/scripts/test.sh`  |
| Dev     | `backend/scripts/dev.sh`   | `frontend/scripts/dev.sh`   |

Or start both servers directly with `./dev.sh`.

## Testing

- **Backend**: unit tests + a mocked ORCID end-to-end flow (see
  `backend/core/tests_e2e_orcid.py`), always against PostgreSQL (local Compose db, or
  `DATABASE_URL` if set). Run via `backend/scripts/test.sh`.
- **Frontend**: typecheck, ESLint, unit tests (vitest + React Testing Library)
  and a production build. Run via `frontend/scripts/test.sh`.
- **Browser (e2e)**: `make e2e` runs five Playwright flows on a throw-away database (setup wizard, documenting with the KuR form,
  adapting the form, a thesaurus term with completeness check and download, a read-only viewer).
- **CI**: GitHub Actions runs `make setup && make test` and, in a second job, `make e2e` on every push and pull request.

Both test scripts clean up the artifacts they produce, so the working tree
stays clean after a run.

## Documentation

Specifications live in `docs/`: the data model (`docs/domain-model.md`), accepted decisions
(`docs/adr/`, index in `docs/adr/README.md`), the roadmap and work packages (`docs/roadmap.md`,
`docs/work-packages/`; `make next` shows what can be started), import formats and the current state
(`docs/STATUS.md`). Agents start from `AGENTS.md`.

See `CHANGELOG.md` for a full record of changes, and `backend/README.md` /
`frontend/README.md` for per-project details.
