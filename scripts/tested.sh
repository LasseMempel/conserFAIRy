#!/usr/bin/env bash
# Exit 0 if `make test` already passed on this code: the commit marked by the last passing run on a clean tree (Makefile),
# or a commit whose changes since it are docs only (docs/, *.md). Usage: scripts/tested.sh [commit]   (default HEAD)
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
commit=${1:-HEAD}
tested=$(cat "$(git rev-parse --git-path conserfairy-tested)" 2>/dev/null || true)
[ -n "$tested" ] && git cat-file -e "$tested^{commit}" 2>/dev/null || exit 1
! git diff --name-only "$tested" "$commit" | grep -qvE '^docs/|\.md$'
