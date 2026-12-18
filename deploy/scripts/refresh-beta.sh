#!/usr/bin/env bash
# Pull origin/beta, rebuild when the tip moves, restart sc-org-tools-beta.
# Safe to run from systemd timer or by hand on the Oracle host.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

REMOTE="${BETA_REMOTE:-origin}"
BRANCH="${BETA_BRANCH:-beta}"
SERVICE="${BETA_SERVICE:-sc-org-tools-beta}"

if [[ ! -d .git ]]; then
  echo "refresh-beta: $ROOT is not a git checkout" >&2
  exit 1
fi

git fetch --prune "$REMOTE" "$BRANCH"
LOCAL="$(git rev-parse HEAD)"
REMOTE_SHA="$(git rev-parse "$REMOTE/$BRANCH")"

if [[ "$LOCAL" == "$REMOTE_SHA" ]] && [[ "${BETA_FORCE:-0}" != "1" ]]; then
  echo "refresh-beta: already at $LOCAL ($REMOTE/$BRANCH)"
  exit 0
fi

echo "refresh-beta: $LOCAL → $REMOTE_SHA"
git checkout --force -B "$BRANCH" "$REMOTE/$BRANCH"
git reset --hard "$REMOTE/$BRANCH"
git clean -fd -e .env.production.local -e data -e node_modules -e .next

export NEXT_PUBLIC_BASE_PATH=/beta
export NEXT_PUBLIC_CHANNEL=beta
# Stamp tip into footer / beta banner (also resolved in next.config if unset).
export NEXT_PUBLIC_BUILD_SHA="$(git rev-parse --short HEAD)"
# npm ci must run with NODE_ENV unset/development so devDependencies
# (Tailwind, etc.) install; production mode omits them and next build fails.
npm ci
export NODE_ENV=production
npm run build

if systemctl is-enabled --quiet "$SERVICE" 2>/dev/null || systemctl cat "$SERVICE" >/dev/null 2>&1; then
  sudo systemctl restart "$SERVICE"
else
  echo "refresh-beta: systemd unit $SERVICE not found — build updated; start the beta process manually" >&2
fi

echo "refresh-beta: live tip $(git rev-parse --short HEAD)"
