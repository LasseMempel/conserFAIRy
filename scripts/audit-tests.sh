#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# Test suite audit (WP-190): raw data for the test pass of a seam audit (docs/audit/README.md § Test pass). Opt-in: `make test-audit`,
# never part of `make test`. Writes into $TEST_AUDIT_OUT (default docs/audit/<yyyy-mm>-tests/raw/, ignored by git):
#   pytest.txt, backend.coverage    per-test coverage contexts (pytest --cov-context=test) and the 30 slowest backend tests
#   vitest.json, vitest-cov/<n>/    the frontend run (durations) and one coverage run per test file (vitest has no per-test contexts)
#   vulture-*.txt, knip-*.txt       unused code without and with the tests, so the difference is code only tests reach
#   summary.md                      the candidates (scripts/audit_tests.py); read them, the tools only point
# ---------------------------------------------------------------------------
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
OUT=$(realpath -m "${TEST_AUDIT_OUT:-docs/audit/$(date +%Y-%m)-tests/raw}")
rm -rf "$OUT" && mkdir -p "$OUT/vitest-cov"
PY=backend/.venv/bin/python

echo "==> Backend: per-test coverage and durations (slow: coverage contexts)..."
(cd backend && COVERAGE_FILE="$OUT/backend.coverage" .venv/bin/python -m pytest -q -p no:cacheprovider \
  --cov=. --cov-context=test --cov-report= --durations=30 > "$OUT/pytest.txt") || echo "WARNING: backend tests failed (see pytest.txt)"

echo "==> Backend: code without readers (vulture), without and with the test modules..."
TESTS='*/tests*.py,*/test_*.py,*/conftest.py,*/testing/*'
(cd backend && .venv/bin/vulture . --min-confidence 60 --exclude ".venv,*/migrations/*,$TESTS" > "$OUT/vulture-prod.txt") || true
(cd backend && .venv/bin/vulture . --min-confidence 60 --exclude ".venv,*/migrations/*" > "$OUT/vulture-all.txt") || true

cd frontend
echo "==> Frontend: one run with durations..."
npx vitest run --reporter=json --outputFile="$OUT/vitest.json" > "$OUT/vitest.log" 2>&1 || echo "WARNING: vitest failed (see vitest.log)"

echo "==> Frontend: coverage per test file (parallel)..."
find src -name '*.test.ts' -o -name '*.test.tsx' | sort | awk '{ print NR " " $0 }' > "$OUT/vitest-files.txt"
xargs -P "${TEST_AUDIT_JOBS:-6}" -L 1 sh -c 'npx vitest run "$2" --coverage.enabled --coverage.provider=v8 \
  --coverage.reporter=json --coverage.reportsDirectory="$0/vitest-cov/$1" --coverage.include="src/**" \
  --coverage.exclude="src/api/**" --coverage.exclude="src/test/**" --coverage.exclude="**/*.test.*" > /dev/null 2>&1 \
  || echo "WARNING: $2 failed"' "$OUT" < "$OUT/vitest-files.txt"

echo "==> Frontend: exports without readers (knip), with the tests and in production mode..."
npx knip --no-progress --reporter compact --include files,exports,types > "$OUT/knip-all.txt" 2>&1 || true
npx knip --production --no-progress --reporter compact --include files,exports,types > "$OUT/knip-prod.txt" 2>&1 || true
cd ..

echo "==> Candidates..."
"$PY" scripts/audit_tests.py "$OUT"
echo "==> Test audit data in $OUT (summary.md first)."
