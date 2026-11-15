#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# conserFAIRy backend test runner
#
# Runs the full pytest suite (unit + mocked ORCID e2e) with a clean test
# database, then removes any build/bytecode artifacts the run produces so the
# working tree stays clean.
#
# Usage:  ./scripts/test.sh
# ---------------------------------------------------------------------------
set -euo pipefail

cd "$(dirname "$0")/.."

if [[ ! -d .venv ]]; then
    echo "ERROR: no .venv found. Run ./scripts/setup.sh first." >&2
    exit 1
fi

PYTHON=".venv/bin/python"

# pytest-django builds an isolated test database automatically and drops it
# when the run finishes. It never touches the development db.sqlite3.
echo "==> Running backend tests..."
"$PYTHON" -m pytest -q

# The rule checker's own tests (scripts/check_rules.py, WP-084): plain git repositories, no Django.
echo "==> Running rule-check tests..."
"$PYTHON" -m pytest -q -p no:django -p no:cacheprovider ../scripts/tests

echo "==> Running linter..."
"$PYTHON" -m ruff check .

# One config for backend, rule checker and seed generator (WP-149 D5); `make format` fixes what this reports.
echo "==> Checking formatting (ruff format)..."
"$PYTHON" -m ruff format --check --config pyproject.toml . ../scripts ../fixtures/build

# Remove artifacts produced by the run so the tree stays clean.
echo "==> Cleaning up build/bytecode artifacts..."
find . -path ./.venv -prune -o -type d -name '__pycache__' -print -exec rm -rf {} + 2>/dev/null || true
rm -rf .pytest_cache .ruff_cache

echo "==> Backend tests passed and workspace is clean."
