#!/usr/bin/env bash
# Point the shared `beta` branch at a tip SHA (or branch) and push.
# Oracle's refresh timer picks up origin/beta within a few minutes.
#
# Never force-pushes a tip that drops BrandMark (or other commits only on
# origin/beta). If your tip lacks current beta history, this merges
# origin/beta into the tip before publishing.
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
BRAND_MARK_PATH="src/components/brand-mark.tsx"

<<<<<<< HEAD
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
  echo "merge $BETA_REF into your tip (keeps BrandMark), then re-run." >&2
  exit 1
else
  echo "publish-beta-tip: tip diverged from $BETA_REF — merging beta into tip so BrandMark is kept" >&2
  MERGE_OUT="$(git merge-tree --write-tree "$TIP_SHA" "$BETA_SHA" 2>&1)" || {
    echo "publish-beta-tip: merge conflict between tip and $BETA_REF:" >&2
    printf '%s\n' "$MERGE_OUT" >&2
    echo "resolve by merging $BETA_REF into your tip, then re-run." >&2
    exit 1
  }
  if [[ "$(printf '%s' "$MERGE_OUT" | wc -l)" -ne 1 ]]; then
    echo "publish-beta-tip: merge conflict between tip and $BETA_REF:" >&2
    printf '%s\n' "$MERGE_OUT" >&2
    echo "resolve by merging $BETA_REF into your tip, then re-run." >&2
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

if ! has_brand_mark "$PUBLISH_SHA"; then
  echo "publish-beta-tip: refusing — ${BRAND_MARK_PATH} missing on ${PUBLISH_SHA:0:7}." >&2
  echo "merge a BrandMark tip (e.g. $BETA_REF / #26) into your tip first." >&2
  exit 1
fi

echo "publish-beta-tip: $REMOTE/$BRANCH → $PUBLISH_SHA (from $TIP → $TIP_SHA; was $BETA_SHA)"
git push --force-with-lease="$REMOTE/$BRANCH:$BETA_SHA" "$REMOTE" "$PUBLISH_SHA:refs/heads/$BRANCH"
=======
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
>>>>>>> origin/beta
echo "publish-beta-tip: done — Oracle timer will rebuild /beta from $BRANCH"
