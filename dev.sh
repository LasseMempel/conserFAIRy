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
# Own process group, so stopping it also reaches the child process Django's autoreloader serves the port from.
setsid backend/scripts/dev.sh &
BACKEND_PID=$!

stop_backend() {
    trap - EXIT INT TERM HUP
    echo "==> Stopping backend..."
    kill -TERM -- "-$BACKEND_PID" 2>/dev/null || true
}
# Stop the backend on Ctrl-C, on a closed terminal (HUP) and on any other exit.
trap stop_backend EXIT INT TERM HUP

echo "==> Starting frontend on http://127.0.0.1:5173 ..."
frontend/scripts/dev.sh
