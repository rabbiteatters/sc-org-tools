#!/usr/bin/env bash
# Point the shared `beta` branch at a tip SHA (or branch) and push.
# Oracle's refresh timer picks up origin/beta within a few minutes.
#
# IMPORTANT: Never replace origin/beta with a tip that drops BrandMark (#26)
# or other stacked beta work. This script:
#   - refuses tips that are strictly behind origin/beta (would rewind history)
#   - auto-merges origin/beta into a diverged tip before publishing
#   - requires src/components/brand-mark.tsx on the published tip
#
# Preferred manual flow when you want an explicit merge commit on your branch:
#   git fetch origin beta
#   git merge origin/beta   # keeps BrandMark / #26 tip
#   ./deploy/scripts/publish-beta-tip.sh HEAD
#
# Skip the BrandMark file guard only when intentional:
#   BETA_ALLOW_DROP_BRANDMARK=1 ./deploy/scripts/publish-beta-tip.sh <sha>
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
BRAND_MARK_PATH="src/components/brand-mark.tsx"

git fetch --prune "$REMOTE" "$BRANCH" || git fetch --prune "$REMOTE"

TIP_SHA="$(git rev-parse "$TIP")"
BETA_REF="$REMOTE/$BRANCH"
if ! git rev-parse --verify "$BETA_REF" >/dev/null 2>&1; then
  echo "publish-beta-tip: missing $BETA_REF after fetch" >&2
  exit 1
fi
BETA_SHA="$(git rev-parse "$BETA_REF")"

has_brand_mark() {
  git cat-file -e "${1}:${BRAND_MARK_PATH}" 2>/dev/null
}

PUBLISH_SHA="$TIP_SHA"

if git merge-base --is-ancestor "$BETA_SHA" "$TIP_SHA"; then
  # Tip already includes current beta history.
  PUBLISH_SHA="$TIP_SHA"
elif git merge-base --is-ancestor "$TIP_SHA" "$BETA_SHA"; then
  # Publishing tip alone would rewind beta and drop BrandMark / other tips.
  echo "publish-beta-tip: refusing — tip ${TIP_SHA:0:7} is behind $BETA_REF (${BETA_SHA:0:7})." >&2
  echo "  Merge $BETA_REF into your tip (keeps BrandMark / #26), then re-run." >&2
  exit 1
else
  echo "publish-beta-tip: tip diverged from $BETA_REF — merging beta into tip so BrandMark is kept" >&2
  MERGE_OUT="$(git merge-tree --write-tree "$TIP_SHA" "$BETA_SHA" 2>&1)" || {
    echo "publish-beta-tip: merge conflict between tip and $BETA_REF:" >&2
    printf '%s\n' "$MERGE_OUT" >&2
    echo "  Resolve by merging $BETA_REF into your tip, then re-run." >&2
    exit 1
  }
  if [[ "$(printf '%s' "$MERGE_OUT" | wc -l)" -ne 1 ]]; then
    echo "publish-beta-tip: merge conflict between tip and $BETA_REF:" >&2
    printf '%s\n' "$MERGE_OUT" >&2
    echo "  Resolve by merging $BETA_REF into your tip, then re-run." >&2
    exit 1
  fi
  TREE="$MERGE_OUT"
  PUBLISH_SHA="$(
    git commit-tree "$TREE" \
      -p "$TIP_SHA" \
      -p "$BETA_SHA" \
      -m "Merge ${BRANCH} (${BETA_SHA:0:7}) into tip (keep BrandMark)."
  )"
fi

if [[ "${BETA_ALLOW_DROP_BRANDMARK:-0}" != "1" ]]; then
  if ! has_brand_mark "$PUBLISH_SHA"; then
    echo "publish-beta-tip: refusing — ${BRAND_MARK_PATH} missing on ${PUBLISH_SHA:0:7}." >&2
    echo "  Merge a BrandMark tip (e.g. $BETA_REF / #26) into your tip first." >&2
    echo "  Override with BETA_ALLOW_DROP_BRANDMARK=1 only if intentional." >&2
    exit 1
  fi
fi

echo "publish-beta-tip: $REMOTE/$BRANCH → $PUBLISH_SHA (from $TIP → $TIP_SHA; was $BETA_SHA)"
git push --force-with-lease="$REMOTE/$BRANCH:$BETA_SHA" "$REMOTE" "$PUBLISH_SHA:refs/heads/$BRANCH"
echo "publish-beta-tip: done — Oracle timer will rebuild /beta from $BRANCH"
