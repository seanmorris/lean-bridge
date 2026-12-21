#!/usr/bin/env bash

set -euo pipefail

DEMO_ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
REPOSITORY_ROOT=$(cd "$DEMO_ROOT/../.." && pwd)

# shellcheck source=../../scripts/env.sh
# shellcheck disable=SC1091
source "$REPOSITORY_ROOT/scripts/env.sh"

GENERATED_DIR="$REPOSITORY_ROOT/build/demos/lean-topological-sort/generated"
mkdir -p "$GENERATED_DIR"
export LEAN_PATH="$GENERATED_DIR${LEAN_PATH:+:$LEAN_PATH}"
for module in TopologicalSortCore TopologicalSortOrderLemmas TopologicalSortTotal TopologicalSortChecks TopologicalSortCycleLemmas TopologicalSort GalleryWords OrderingGraph; do
  lean -R "$DEMO_ROOT" -o "$GENERATED_DIR/$module.olean" "$DEMO_ROOT/$module.lean"
done
lean -R "$DEMO_ROOT" "$DEMO_ROOT/Tests.lean"
node "$DEMO_ROOT/generate-proof-audit.mjs"

if [[ ${1:-} == --package ]]; then
  cd "$REPOSITORY_ROOT"
  node demos/package-build.mjs topological-sort
fi
