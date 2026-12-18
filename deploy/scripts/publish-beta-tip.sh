#!/usr/bin/env bash
# Point the shared `beta` branch at a tip SHA (or branch) and push.
# Oracle's refresh timer picks up origin/beta within a few minutes.
#
# Usage:
#   ./deploy/scripts/publish-beta-tip.sh ab5509a
#   ./deploy/scripts/publish-beta-tip.sh origin/cursor/home-page-widgets-73a8
#
# IMPORTANT: Never replace origin/beta with a tip that drops BrandMark (#26)
# or other stacked beta work. Prefer:
#   git fetch origin beta
#   git checkout -B beta origin/beta
#   git merge --no-ff <your-tip>   # or cherry-pick onto origin/beta
#   ./deploy/scripts/publish-beta-tip.sh HEAD
#
# Skip the BrandMark guard only when intentional:
#   BETA_ALLOW_DROP_BRANDMARK=1 ./deploy/scripts/publish-beta-tip.sh <sha>
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

if [[ $# -lt 1 ]]; then
  echo "usage: $0 <commit-ish>" >&2
  exit 2
fi

TIP="$1"
REMOTE="${BETA_REMOTE:-origin}"
BRANCH="${BETA_BRANCH:-beta}"

git fetch --prune "$REMOTE"
SHA="$(git rev-parse "$TIP")"

# Guard: tip must keep BrandMark (introduced via #26 / app-icon tip).
if [[ "${BETA_ALLOW_DROP_BRANDMARK:-0}" != "1" ]]; then
  if ! git cat-file -e "${SHA}:src/components/brand-mark.tsx" 2>/dev/null; then
    echo "publish-beta-tip: refusing $SHA — missing src/components/brand-mark.tsx" >&2
    echo "  Stack on current origin/$BRANCH (or merge #26 BrandMark tip) before publishing." >&2
    echo "  Override with BETA_ALLOW_DROP_BRANDMARK=1 only if intentional." >&2
    exit 1
  fi
fi

echo "publish-beta-tip: $REMOTE/$BRANCH → $SHA ($TIP)"
git push --force-with-lease "$REMOTE" "$SHA:refs/heads/$BRANCH"
echo "publish-beta-tip: done — Oracle timer will rebuild /beta from $BRANCH"
