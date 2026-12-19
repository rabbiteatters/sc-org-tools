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

# Identity (accounts + beta invites/grants) must use the same Postgres as prod.
pin_shared_identity() {
  local envf=".env.production.local"
  local prod_env=""
  local prod_url=""
  [[ -f "$envf" ]] || return 1
  if grep -Eq '^[[:space:]]*SHARED_DATABASE_URL=.+' "$envf"; then
    return 1
  fi
  for candidate in \
    "${PROD_ENV_FILE:-}" \
    "$ROOT/../sc-org-tools/.env.production.local" \
    "/home/ubuntu/StarCitizen/sc-org-tools/.env.production.local"; do
    [[ -n "$candidate" && -f "$candidate" ]] || continue
    prod_env="$candidate"
    break
  done
  [[ -n "$prod_env" ]] || return 1
  prod_url="$(grep -E '^[[:space:]]*DATABASE_URL=' "$prod_env" | tail -n 1 | cut -d= -f2- | sed -e 's/^["'\'']//' -e 's/["'\'']$//')"
  [[ -n "$prod_url" ]] || return 1
  printf '\n# Shared with prod so beta invite codes and grants match the live site.\nSHARED_DATABASE_URL=%s\n' "$prod_url" >> "$envf"
  export SHARED_DATABASE_URL="$prod_url"
  echo "refresh-beta: pinned SHARED_DATABASE_URL to the prod identity database" >&2
  return 0
}

PINNED=0
if pin_shared_identity; then
  PINNED=1
fi

if [[ "$LOCAL" == "$REMOTE_SHA" ]] && [[ "${BETA_FORCE:-0}" != "1" ]] && [[ "$PINNED" != "1" ]]; then
  echo "refresh-beta: already at $LOCAL ($REMOTE/$BRANCH)"
  exit 0
fi

echo "refresh-beta: $LOCAL → $REMOTE_SHA"
git checkout --force -B "$BRANCH" "$REMOTE/$BRANCH"
git reset --hard "$REMOTE/$BRANCH"
# Keep env + on-disk PGlite (beta invite codes / grants) + deps + build cache.
# `data/` is gitignored; -e data is belt-and-suspenders. Do not add -x.
git clean -fd -e .env.production.local -e data -e data/pglite -e node_modules -e .next

# Next and migrate need DATABASE_URL / SHARED_DATABASE_URL from the env file.
if [[ -f .env.production.local ]]; then
  set -a
  # shellcheck disable=SC1091
  source .env.production.local
  set +a
fi

if [[ -f .env.production.local ]]; then
  if ! grep -Eq '^[[:space:]]*(SHARED_)?DATABASE_URL=.+' .env.production.local \
    && ! grep -Eq '^[[:space:]]*(SHARED_)?PGLITE_DATA_DIR=.+' .env.production.local; then
    echo "refresh-beta: warning — no DATABASE_URL / SHARED_DATABASE_URL or PGlite dir in .env.production.local; using ./data/pglite under cwd. Point identity at the same Postgres as prod so invites match." >&2
  fi
fi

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
