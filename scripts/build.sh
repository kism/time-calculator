#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

pnpm typecheck

# Strip any credentials CI may have put in the remote URL
repo=$(git remote get-url origin 2>/dev/null | sed 's|//[^@/]*@|//|' || true)
sha=$(git rev-parse HEAD 2>/dev/null || true)
# Args replace `build`, e.g. `previews deploy` for a Preview, which needs its own build
VITE_SOURCE="$repo @ $sha" cf "${@:-build}"
