#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
source scripts/env.sh
mkdir -p demos/lean-policy/runtime
node demos/check-package.mjs lean-policy
if [[ ${1:-} == --package ]]; then
  node demos/package-build.mjs policy
fi
