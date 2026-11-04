#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# conserFAIRy — start backend + frontend dev servers together.
#
# Starts the Django backend in the background and the Vite frontend in the
# foreground. When the frontend exits (Ctrl-C), the backend is stopped too.
#
# Usage:  ./dev.sh
# ---------------------------------------------------------------------------
set -euo pipefail

cd "$(dirname "$0")"

echo "==> Starting backend on http://127.0.0.1:8000 ..."
backend/scripts/dev.sh &
BACKEND_PID=$!

# Stop the backend if we are interrupted.
trap 'echo "==> Stopping backend..."; kill "$BACKEND_PID" 2>/dev/null || true' EXIT INT TERM

echo "==> Starting frontend on http://127.0.0.1:5173 ..."
frontend/scripts/dev.sh
