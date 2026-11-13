#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# conserFAIRy backend development server
#
# Starts the Django dev server on 127.0.0.1:8000 (matches the frontend Vite
# proxy target). Uses auto-reload.
#
# Usage:  ./scripts/dev.sh
# ---------------------------------------------------------------------------
set -euo pipefail

cd "$(dirname "$0")/.."

if [[ ! -d .venv ]]; then
    echo "ERROR: no .venv found. Run ./scripts/setup.sh first." >&2
    exit 1
fi

# Cache table of the database cache (WP-080); idempotent, so existing dev databases get it too.
.venv/bin/python manage.py createcachetable
exec .venv/bin/python manage.py runserver 127.0.0.1:8000
