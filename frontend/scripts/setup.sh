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

echo "==> Frontend setup complete. Start it with: ./scripts/dev.sh"
