#!/usr/bin/env bash
# Point the shared `beta` branch at a tip SHA (or branch) and push.
# Oracle's refresh timer picks up origin/beta within a few minutes.
#
# Usage:
#   ./deploy/scripts/publish-beta-tip.sh ab5509a
#   ./deploy/scripts/publish-beta-tip.sh origin/cursor/home-page-widgets-73a8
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
echo "publish-beta-tip: $REMOTE/$BRANCH → $SHA ($TIP)"
git push --force-with-lease "$REMOTE" "$SHA:refs/heads/$BRANCH"
echo "publish-beta-tip: done — Oracle timer will rebuild /beta from $BRANCH"
