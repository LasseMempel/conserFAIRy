#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# conserFAIRy frontend test runner
#
# Runs typecheck, lint, unit tests (vitest) and a production build, then removes the generated
# dist/ output so the working tree stays clean.
#
# Note: lint has pre-existing warnings in shadcn/ui scaffold files that are
# unrelated to project code; they do not fail the build.
#
# Usage:  ./scripts/test.sh
# ---------------------------------------------------------------------------
set -euo pipefail

cd "$(dirname "$0")/.."

if [[ ! -d node_modules ]]; then
    echo "ERROR: no node_modules found. Run ./scripts/setup.sh first." >&2
    exit 1
fi

echo "==> Typecheck (tsc --noEmit)..."
npm run typecheck

echo "==> Lint (eslint)..."
npm run lint

# API calls go through the generated clients (AGENTS.md). WP-004 removes the auth-client exception.
echo "==> No ad-hoc fetch outside src/api/ and src/lib/auth-client.ts..."
if grep -rnE '\bfetch\(' src --include='*.ts' --include='*.tsx' | grep -vE '^src/(api/|lib/auth-client\.ts:)'; then
    echo "ERROR: use the generated API client instead of fetch()." >&2
    exit 1
fi

echo "==> Unit tests (vitest)..."
npm test

echo "==> Production build..."
npm run build

# Remove build output produced by the run.
echo "==> Cleaning up dist/..."
rm -rf dist

echo "==> Frontend tests passed and workspace is clean."
