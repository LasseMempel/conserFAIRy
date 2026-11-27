# ---------------------------------------------------------------------------
# conserFAIRy — top-level orchestration
#
# Wraps the per-subproject scripts (backend/scripts, frontend/scripts) so you
# can run setup / tests / dev servers for the whole app with a single command.
#
# Common commands:
#   make setup     # install deps for backend + frontend
#   make format    # ruff format (backend, scripts/, fixtures/build/) and Prettier (frontend ts/tsx)
#   make test      # rule check (scripts/check_rules.py), then backend + frontend test suites
#   make dev       # start backend + frontend dev servers together
#   make clean     # remove generated artifacts
#   make api       # export the OpenAPI spec and regenerate the TypeScript client
#   make e2e       # browser end-to-end tests (Playwright) on their own database and servers (8001/5174)
#   make demo      # load the seeds and the example project (dev database; STACK=1 for the Docker stack)
#   make badduerkheim # load the Bad Dürkheim example (fixtures/examples/kulturerbe/; ORCID=<iD> as owner and gdke admin; STACK=1)
#   make test-audit # opt-in test suite audit data (WP-190): coverage per test, code only tests reach, slowest tests
# ---------------------------------------------------------------------------

.PHONY: setup test test-audit tested format dev backend frontend clean hooks ensure-db db up down logs backup restore db-reset api api-check e2e demo badduerkheim

COMPOSE_DEV = docker compose -f docker-compose.yml -f docker-compose.dev.yml

# Start the local PostgreSQL unless DATABASE_URL points elsewhere (CI sets it).
ensure-db:
	@if [ -z "$$DATABASE_URL" ]; then $(MAKE) --no-print-directory db; fi

setup: hooks ensure-db
	@scripts/ensure-env.sh
	@echo "==> Setting up backend..."
	@backend/scripts/setup.sh
	@echo "==> Setting up frontend..."
	@frontend/scripts/setup.sh
	@echo "==> Setup complete."

# Backend tests run against PostgreSQL: the local Compose db (make db) or $$DATABASE_URL.
test: ensure-db
	@echo "==> Checking engineering rules..."
	@python3 scripts/check_rules.py
	@echo "==> Testing backend..."
	@backend/scripts/test.sh
	@echo "==> Testing frontend..."
	@frontend/scripts/test.sh
	@echo "==> All tests passed."
	@# Remember the tested commit when the tree is clean, so the pre-push hook does not run the same suite again.
	@if [ -z "$$(git status --porcelain)" ]; then git rev-parse HEAD > "$$(git rev-parse --git-path conserfairy-tested)"; fi

# WP-190: raw data for the test pass of a seam audit (docs/audit/README.md § Test pass), into docs/audit/<yyyy-mm>-tests/raw/
# (ignored by git; TEST_AUDIT_OUT overrides). Slow and opt-in: never part of `make test`, the pre-push hook or CI.
test-audit: ensure-db
	@scripts/audit-tests.sh

# WP-149: 120 characters on both sides; `make test` fails on unformatted code. Migrations are excluded (pyproject.toml).
format:
	@cd backend && uv run ruff format --config pyproject.toml . ../scripts ../fixtures/build
	@cd frontend && npm run --silent format

# Did `make test` already pass on this code (marked commit, or only docs changed since)? Used by the pre-push hook and reviews.
tested:
	@if scripts/tested.sh; then echo "==> make test passed on this code"; else echo "==> not tested yet: run make test"; exit 1; fi

# Not part of `make test` (pre-push hook stays fast); CI runs it in its own job (WP-020).
# WP-057: never the dev database: <db>_e2e is recreated per run (kept afterwards for debugging) and Playwright starts its own servers.
e2e: ensure-db
	@set -e; url=$$(cd backend && E2E=1 uv run python manage.py e2e_database); \
	  (cd backend && DATABASE_URL=$$url uv run python manage.py migrate --noinput -v0 && DATABASE_URL=$$url uv run python manage.py createcachetable); \
	  cd frontend && E2E_DATABASE_URL=$$url npx playwright test

# WP-026: thesaurus, KuR data model, KuR form and the invented example project (idempotent). STACK=1 runs it in the Docker stack,
# which reads fixtures/ from a read-only mount.
demo:
ifeq ($(STACK),1)
	@docker compose exec -T backend python manage.py seed_demo
	@echo "==> Demo data loaded. Open http://localhost:8080 and follow docs/demo.md."
else
	@$(MAKE) --no-print-directory ensure-db
	@cd backend && uv run python manage.py seed_demo
	@echo "==> Demo data loaded. Start the app with 'make dev', open http://127.0.0.1:5173 and follow docs/demo.md."
endif

# Bad Dürkheim example (fixtures/examples/README.md, row kulturerbe/): two vocabularies, data model and form (continued, i.e.
# editable, keeping the file's addresses) and the documentation project, all in the organisation gdke (GDKE Rheinland-Pfalz).
# ORCID=<iD> (logged in once) makes that person admin of gdke and owner of the five projects; without it they have no owner and
# gdke must exist already. Idempotent: existing projects are left alone, so after editing the files run
# `make db-reset demo badduerkheim ORCID=…`. CIDOC CRM first: the data model builds on it.
KEO_PROJECTS = fundstellentypen epochen kulturerbe-modell kulturerbe-formular kulturerbe-badduerkheim
KEO_SEEDS = seed_cidoc && \
	$(if $(ORCID),$(KEO_RUN) create_organisation --segment gdke --name-de "Generaldirektion Kulturelles Erbe Rheinland-Pfalz" \
	  --name-en "Directorate General for Cultural Heritage Rhineland-Palatinate" --identifier https://ror.org/03mpa3n40 \
	  --admin $(ORCID) && ,)\
	$(KEO_RUN) seed_vocabulary $(KEO)/fundstellentypen.ttl --slug fundstellentypen --mode continued --addresses file && \
	$(KEO_RUN) seed_vocabulary $(KEO)/epochen.ttl --slug epochen --mode continued --addresses file && \
	$(KEO_RUN) seed_ontology $(KEO)/kulturerbe-ontologie.ttl --slug kulturerbe-modell --mode continued --addresses file && \
	$(KEO_RUN) seed_profile $(KEO)/kulturerbe-formular.ttl --slug kulturerbe-formular --mode continued && \
	$(KEO_RUN) seed_example --file $(KEO)/kulturerbe-badduerkheim.json \
	$(if $(ORCID),&& $(KEO_RUN) adopt_projects $(KEO_PROJECTS) --owner $(ORCID) --organisation gdke,)
badduerkheim:
ifeq ($(STACK),1)
	@$(eval KEO_RUN = docker compose exec -T backend python manage.py)
	@$(eval KEO = /fixtures/examples/kulturerbe)
	@$(KEO_RUN) $(KEO_SEEDS)
	@echo "==> Bad Dürkheim example loaded. Open http://localhost:8080/p/kulturerbe-badduerkheim/records."
else
	@$(MAKE) --no-print-directory ensure-db
	@$(eval KEO_RUN = uv run python manage.py)
	@$(eval KEO = ../fixtures/examples/kulturerbe)
	@cd backend && $(KEO_RUN) $(KEO_SEEDS)
	@echo "==> Bad Dürkheim example loaded. Start the app with 'make dev' and open http://127.0.0.1:5173/p/kulturerbe-badduerkheim/records."
endif

dev: ensure-db
	@echo "==> Starting backend + frontend dev servers (Ctrl-C to stop)..."
	@./dev.sh

# Start a single dev server.
backend:
	@backend/scripts/dev.sh

frontend:
	@frontend/scripts/dev.sh

clean:
	@rm -rf backend/.pytest_cache backend/.ruff_cache
	@find backend -type d -name '__pycache__' -exec rm -rf {} + 2>/dev/null || true
	@rm -rf frontend/dist
	@echo "==> Cleaned generated artifacts."

# --- Generated API client (WP-003) -----------------------------------------
# No running server needed: the spec is exported with manage.py and committed.
api:
	@cd backend && uv run python manage.py export_openapi_schema --api core.api.api --indent 2 --output ../frontend/openapi/app.json
	@cd backend && uv run python manage.py export_allauth_spec --output ../frontend/openapi/allauth.json
	@cd frontend && npm run --silent api:generate
	@echo "==> API client regenerated (frontend/src/api/)."

# CI: fails when the committed spec or client is stale.
api-check: api
	@if [ -n "$$(git status --porcelain -- frontend/openapi frontend/src/api)" ]; then \
	  git status --short -- frontend/openapi frontend/src/api; \
	  echo "ERROR: generated API client is stale; run 'make api' and commit." >&2; exit 1; fi
	@echo "==> API client is up to date."

# --- Docker Compose ---------------------------------------------------------
db:
	@$(COMPOSE_DEV) up -d --wait db
	@echo "==> PostgreSQL is up on 127.0.0.1:5432."

# Drops and recreates the Compose database (dev and stack share it), then migrates. All local data is lost.
db-reset: db
	@$(COMPOSE_DEV) exec -T db sh -c 'dropdb -U "$$POSTGRES_USER" --force --if-exists "$$POSTGRES_DB" && createdb -U "$$POSTGRES_USER" "$$POSTGRES_DB"'
	@cd backend && uv run python manage.py migrate --noinput
	@echo "==> Database recreated and migrated."

up:
	@docker compose up -d --build --wait
	@echo "==> Stack is up on http://localhost:8080"

down:
	@docker compose down

logs:
	@docker compose logs -f --tail=100

backup:
	@mkdir -p backups
	@f=backups/conserfairy-$$(date +%Y%m%d-%H%M%S).dump; \
	 docker compose exec -T db sh -c 'pg_dump -U "$$POSTGRES_USER" -d "$$POSTGRES_DB" -Fc' > $$f && echo "==> Wrote $$f"

restore:
	@test -n "$(FILE)" || (echo "Usage: make restore FILE=backups/<file>.dump" >&2; exit 1)
	@docker compose exec -T db sh -c 'pg_restore -U "$$POSTGRES_USER" -d "$$POSTGRES_DB" --clean --if-exists --no-owner' < $(FILE)
	@echo "==> Restored $(FILE)"

hooks:
	@git config core.hooksPath scripts/hooks
	@git config blame.ignoreRevsFile .git-blame-ignore-revs
	@echo "==> Git hooks installed (pre-push runs make test)."

next:
	@python3 scripts/wp_status.py

.PHONY: next
