#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# conserFAIRy frontend development server
#
# Starts the Vite dev server on 127.0.0.1:5173, proxying /_allauth and
# /accounts to the Django backend (see vite.config.ts).
#
# Usage:  ./scripts/dev.sh
# ---------------------------------------------------------------------------
set -euo pipefail

cd "$(dirname "$0")/.."

if [[ ! -d node_modules ]]; then
    echo "ERROR: no node_modules found. Run ./scripts/setup.sh first." >&2
    exit 1
fi

exec npm run dev
