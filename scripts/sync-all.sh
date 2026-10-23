#!/usr/bin/env bash
#
# Full refresh of this workspace (scflow-plugin) from its sibling repositories.
#
# Steps:
#   1. pull scflow-plugin (this repo) from GitHub
#   2. pull scflow-app-framework, export the studio shell + contracts (bun),
#      then commit and push the regenerated plugin-studio files (docs, ...)
#   3. build core (npm — its packages are built with npm, not bun)
#   4. run `bun run sync:packages` here to copy packages + harness
#   5. check plugins against the exported contracts, then commit and push
#
# Layout expected (all repos side by side):
#   <parent>/scflow-plugin        (this workspace)
#   <parent>/core
#   <parent>/scflow-app-framework
#
# Usage: ./scripts/sync-all.sh [--parent <dir>] [--no-push]
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PARENT="$(dirname "$ROOT")"
PUSH=1

while [[ $# -gt 0 ]]; do
  case "$1" in
    --parent) PARENT="$(cd "$2" && pwd)"; shift 2 ;;
    --no-push) PUSH=0; shift ;;
    *) echo "sync-all: unknown option $1" >&2; exit 1 ;;
  esac
done

step() { echo; echo "==> $*"; }

# 0. Lovable only syncs the default branch: refuse to run elsewhere
SYNC_BRANCH="${SYNC_BRANCH:-main}"
CURRENT_BRANCH="$(git -C "$ROOT" rev-parse --abbrev-ref HEAD)"
if [ "$CURRENT_BRANCH" != "$SYNC_BRANCH" ]; then
  echo "error: scflow-plugin is on branch '$CURRENT_BRANCH', not '$SYNC_BRANCH'." >&2
  echo "Lovable only sees '$SYNC_BRANCH'. Run: git -C \"$ROOT\" checkout $SYNC_BRANCH" >&2
  echo "(override with SYNC_BRANCH=<branch> if Lovable follows another branch)" >&2
  exit 1
fi

# 1. Update scflow-plugin from GitHub
step "1/5 pull scflow-plugin"
git -C "$ROOT" pull --ff-only

# 2. Export the studio template before copying its shell and contracts,
#    then commit + push what the export regenerated (plugin-studio docs, ...)
step "2/5 pull + studio:export + commit scflow-app-framework"
FRAMEWORK="$PARENT/scflow-app-framework"
git -C "$FRAMEWORK" pull --ff-only
( cd "$FRAMEWORK" && bun install && bun run studio:export )
git -C "$FRAMEWORK" add -A
if git -C "$FRAMEWORK" diff --cached --quiet; then
  echo "scflow-app-framework: nothing to commit after export"
else
  git -C "$FRAMEWORK" commit -m "chore: update plugin-studio export and docs"
  if [[ $PUSH -eq 1 ]]; then
    git -C "$FRAMEWORK" push
  else
    echo "scflow-app-framework committed locally (--no-push)"
  fi
fi

# 3. Build core (npm)
step "3/5 build core (npm)"
( cd "$PARENT/core" && npm install && npm run build )

# 4. Synchronise packages + harness into this workspace
step "4/5 sync:packages"
( cd "$ROOT" && bun run sync:packages && bun install )

# 5. Validate the plugins before committing and pushing
step "5/5 check + commit + push scflow-plugin"
( cd "$ROOT" && bun run check )
git -C "$ROOT" add -A
if git -C "$ROOT" diff --cached --quiet; then
  echo "nothing to commit: workspace already up to date"
else
  git -C "$ROOT" commit -m "chore: sync packages and harness from core + scflow-app-framework"
  if [[ $PUSH -eq 1 ]]; then
    git -C "$ROOT" push
  else
    echo "committed locally (--no-push): run \`git push\` when ready"
  fi
fi

echo
echo "sync-all: done"
