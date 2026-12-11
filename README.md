# conserFAIRy

[![ci](https://github.com/LasseMempel/conserFAIRy/actions/workflows/ci.yml/badge.svg)](https://github.com/LasseMempel/conserFAIRy/actions/workflows/ci.yml)

Web app for building SKOS vocabularies and ontologies and for documenting conservation work with forms generated from SHACL
shapes. Everything is published as linked open data (FAIR).

**Status: research prototype.** It is under active development and not yet in production use. Data formats and APIs may change
without migration.

## What works
- **Sign-in** with ORCID only. Organisations, projects (private or public) and roles (owner, editor, viewer).
- **Vocabularies (SKOS)**: concept hierarchies, notations, matches to other vocabularies.
- **Data models (OWL)**: classes and properties, shown as a graph or a table; can build on other models (e.g. CIDOC CRM).
- **Forms (SHACL)**: a form designer that writes class forms; a documentation project pins one form version.
- **Records**: entry forms generated from that form, with term pickers, links between records, a completeness check and a graph view.
- **Releases**: immutable versions with stable URIs; a resolver with content negotiation at `/id/…`.
- **Import / export**: Turtle, JSON-LD, RDF/XML, CSV; SKOS, OWL and SHACL imports with an import report.
- **Seeds**: CIDOC CRM and its extensions, the LEIZA conservation thesaurus, the KuR data model and form, plus an invented example.

Stack: Django 6 + django-ninja + django-allauth (`backend/`), React 19 + TypeScript + Vite + shadcn/ui (`frontend/`), PostgreSQL.

## Setup
You need Linux or macOS, `make`, Docker with Compose, [`uv`](https://docs.astral.sh/uv/), Node.js 22, and an ORCID **sandbox**
API client ([sandbox.orcid.org](https://sandbox.orcid.org) → Developer tools). Its redirect URI is
`<app URL>/accounts/orcid/login/callback/`.

**Dev** (app on http://127.0.0.1:5173):
```sh
cp .env.example .env && cp backend/.env.example backend/.env   # put ORCID_CLIENT_ID/SECRET in backend/.env
make setup    # PostgreSQL in Docker, backend + frontend deps, git hooks
make demo     # seeds + example project
make dev
```

**Docker stack** (app on http://localhost:8080):
```sh
cp .env.example .env    # ORCID keys, POSTGRES_PASSWORD
make setup              # also generates SECRET_KEY
make up && make demo STACK=1
```

After you have signed in once, make yourself a site admin:
`cd backend && uv run python manage.py make_site_admin <ORCID iD>`, or the same command through `docker compose exec backend` for
the stack.

Details: [`docs/install.md`](docs/install.md) covers path prefixes, themes, backups and production behind a TLS proxy (images are
built on a version tag; none has been released yet). [`docs/demo.md`](docs/demo.md) is a 25-minute demo script.

## Tests
```sh
make test    # rule checks, backend (pytest + ruff), frontend (typecheck, lint, vitest, build)
make e2e     # Playwright flows on a throw-away database
```
Known issue: four of the five e2e flows are out of date after the KuR form was restructured (November 2026). The app works; the
tests look for fields on the wrong form page.

## Docs
- `docs/STATUS.md`: current state, one page.
- `docs/domain-model.md`: entities and fields.
- `docs/adr/`: architecture decisions.
- `docs/roadmap.md` and `docs/work-packages/`: planning.
- `CHANGELOG.md`: history.
- `AGENTS.md`: the development process (agent-driven).

## License
MIT (`LICENSE`). The seed files keep their own licences (CIDOC CRM family: CC BY 4.0), see `docs/install.md` § 4.
