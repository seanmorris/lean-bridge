#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
source scripts/env.sh
mkdir -p demos/lean-discount/runtime
node demos/check-package.mjs lean-discount
if [[ ${1:-} == --package ]]; then
  node demos/package-build.mjs discount
fi
