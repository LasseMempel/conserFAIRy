#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# conserFAIRy frontend setup
#
# Installs npm dependencies.
#
# Usage:  ./scripts/setup.sh
# ---------------------------------------------------------------------------
set -euo pipefail

cd "$(dirname "$0")/.."

echo "==> Installing npm dependencies..."
npm install

# Chromium for the Playwright e2e tests (make e2e). CI's unit-test job skips it; its e2e job installs it with system deps.
if [[ -z "${SKIP_BROWSERS:-}" ]]; then
    echo "==> Installing Chromium for Playwright..."
    npx playwright install chromium
fi

echo "==> Frontend setup complete. Start it with: ./scripts/dev.sh"
