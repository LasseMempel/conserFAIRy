# ---------------------------------------------------------------------------
# conserFAIRy — top-level orchestration
#
# Wraps the per-subproject scripts (backend/scripts, frontend/scripts) so you
# can run setup / tests / dev servers for the whole app with a single command.
#
# Common commands:
#   make setup     # install deps for backend + frontend
#   make test      # run backend + frontend test suites
#   make dev       # start backend + frontend dev servers together
#   make clean     # remove generated artifacts
# ---------------------------------------------------------------------------

.PHONY: setup test dev backend frontend clean hooks

setup: hooks
	@echo "==> Setting up backend..."
	@backend/scripts/setup.sh
	@echo "==> Setting up frontend..."
	@frontend/scripts/setup.sh
	@echo "==> Setup complete."

test:
	@echo "==> Testing backend..."
	@backend/scripts/test.sh
	@echo "==> Testing frontend..."
	@frontend/scripts/test.sh
	@echo "==> All tests passed."

dev:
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

hooks:
	@git config core.hooksPath scripts/hooks
	@echo "==> Git hooks installed (pre-push runs make test)."

next:
	@python3 scripts/wp_status.py

.PHONY: next
