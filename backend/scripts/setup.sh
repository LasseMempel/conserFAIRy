#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# conserFAIRy backend setup
#
# Creates the virtual environment, installs dependencies (incl. dev deps),
# and applies database migrations.
#
# Usage:  ./scripts/setup.sh
# ---------------------------------------------------------------------------
set -euo pipefail

cd "$(dirname "$0")/.."

if ! command -v uv >/dev/null 2>&1; then
    echo "ERROR: 'uv' is required but not installed (https://docs.astral.sh/uv/)." >&2
    exit 1
fi

if [[ ! -f .env ]]; then
    echo "==> Creating .env from .env.example (edit it with your credentials)..." 
    cp .env.example .env
fi

echo "==> Installing dependencies (uv sync)..."
uv sync

echo "==> Applying database migrations..."
.venv/bin/python manage.py migrate
.venv/bin/python manage.py createcachetable

echo "==> Backend setup complete. Start it with: ./scripts/dev.sh"
