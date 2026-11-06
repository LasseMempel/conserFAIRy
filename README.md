# conserFAIRy

[![ci](https://github.com/LasseMempel/conserFAIRy/actions/workflows/ci.yml/badge.svg)](https://github.com/LasseMempel/conserFAIRy/actions/workflows/ci.yml)

Academic web application for FAIR data management with ORCID-based
authentication.

- **Frontend**: React 19 + TypeScript + Vite + shadcn/ui (`frontend/`)
- **Backend**: Django 6 + django-allauth (headless ORCID login) + Django Ninja
  (`backend/`)

## Quick start

From the repository root, use the `Makefile` to orchestrate both subprojects
(requires `make`, standard on Linux/macOS):

```bash
make setup     # install backend + frontend dependencies
make dev       # start backend + frontend dev servers together
make test      # run the full backend + frontend test suites
make clean     # remove generated artifacts
```

The same operations are available as per-subproject scripts:

| Action  | Backend                    | Frontend                    |
| ------- | -------------------------- | --------------------------- |
| Setup   | `backend/scripts/setup.sh` | `frontend/scripts/setup.sh` |
| Test    | `backend/scripts/test.sh`  | `frontend/scripts/test.sh`  |
| Dev     | `backend/scripts/dev.sh`   | `frontend/scripts/dev.sh`   |

Or start both servers directly with `./dev.sh`.

## Testing

- **Backend**: unit tests + a mocked ORCID end-to-end flow (see
  `backend/core/tests_e2e_orcid.py`). Run via `backend/scripts/test.sh`.
- **Frontend**: typecheck, ESLint, unit tests (vitest + React Testing Library)
  and a production build. Run via `frontend/scripts/test.sh`.
- **CI**: GitHub Actions runs `make setup && make test` on every push and pull request.

Both test scripts clean up the artifacts they produce, so the working tree
stays clean after a run.

## Documentation

Specifications live in `docs/`: the data model (`docs/domain-model.md`), accepted decisions
(`docs/adr/`, index in `docs/adr/README.md`), the roadmap and work packages (`docs/roadmap.md`,
`docs/work-packages/`; `make next` shows what can be started), import formats and the current state
(`docs/STATUS.md`). Agents start from `AGENTS.md`.

See `CHANGELOG.md` for a full record of changes, and `backend/README.md` /
`frontend/README.md` for per-project details.
