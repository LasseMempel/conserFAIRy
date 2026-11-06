# AGENTS.md — conserFAIRy

Web app for creating, validating and sharing SKOS vocabularies and ontologies, and for documenting
conservation work with schema-driven forms (FAIR data, LOD export). Monorepo: `backend/` (Django),
`frontend/` (React SPA), `docs/` (specs), `plan/` (legacy planning notes, read-only reference).

## Read first, in this order
1. `docs/domain-model.md` — the data model. Do not invent entities or fields outside it.
2. `docs/adr/` — accepted decisions. Do not re-open them; if one is wrong, stop and say so.
3. The work package you were given (`docs/work-packages/WP-xxx.md`). Do only that package.
4. `docs/STATUS.md` — what exists today. Update it when you finish.

## Which work package may I start?
- Run `python3 scripts/wp_status.py` (or `make next`). Work only on a package listed under "Delegable now": its file has `Status: ready` and all its
  dependencies are `done`. Never start a roadmap entry that has no file in `docs/work-packages/` or has `Status: draft`.
- If the next package in the roadmap is not delegable, **stop** and tell the user which package needs to be written or approved. Do not improvise it.
- When you finish a package: set its `Status: done`, update `docs/STATUS.md` and `CHANGELOG.md`, then report; do not continue with the next package unasked.
- Only a human sets `Status: ready`.

## Commands
- `make setup` / `make test` / `make dev` (root). Backend: `backend/scripts/test.sh` (pytest + ruff).
  Frontend: `frontend/scripts/test.sh` (typecheck, lint, vitest, build).
- Python is managed with `uv`; never use `pip install`. JS packages with `npm`.
- A work package is done only when `make test` passes.

## Engineering rules
- **Read before write.** Search the codebase for an existing helper/component before creating one.
- **Extend, don't copy.** Never create `foo_v2`; refactor the original (parameters, composition).
- **Size limits.** A file over ~300 lines or a function over ~50 lines must be split before you add to it.
- **State in classes.** Shared state, domain services and DB access live in classes/services, not loose functions.
- **No dead code.** Delete instead of commenting out. Fix small mess you touch (types, duplicates).
- **Tests are part of the change.** Backend: `pytest` + `pytest-django`. Frontend: `vitest` + React Testing Library.
  Every new endpoint gets a permission test (allowed and denied).
- **No new dependency** without naming it and the reason in the work package summary.
- Specs, code, commits and comments are English. UI strings go through i18n (de + en), never hardcoded.

## Backend conventions
- Django 6, django-ninja at `/api/`, one `api` module per app; schemas are Pydantic/Ninja schemas.
- Business logic in `services/`, not in views or schemas. Permission checks in one place (`core/permissions.py`).
- Settings come from `.env` via django-environ. Never hardcode secrets or hosts.
- Do not weaken anything in the production security block of `settings.py` (cookies, HSTS, CSRF).

## Frontend conventions
- Check `src/components/` and `src/components/ui/` before creating a component; add shadcn parts with `npx shadcn@latest add <name>`.
- Colors only via CSS variables from `src/index.css`; no hex values.
- Routes in `src/App.tsx`, layouts in `src/layouts/`, pages in `src/pages/` (compose, no inline logic), app components in `src/components/`.
- Server state with TanStack Query; API calls only through the generated client (`src/api/`), never ad-hoc `fetch`.
- Forms are generated from JSON Schema; never hardcode form fields.

## Security-sensitive areas (flag in the PR/summary, a human or a stronger model reviews)
Auth, permissions/roles, anything that touches `settings.py` security, file upload/import parsers,
anything that renders user-supplied HTML/markdown.

## Workflow
One work package = one commit series. Update `CHANGELOG.md` and `docs/STATUS.md`. If the spec is
ambiguous or contradicts the code, stop and ask; do not guess. Add open points to `docs/open-questions.md`.
