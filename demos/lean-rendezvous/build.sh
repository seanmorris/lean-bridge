#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
source scripts/env.sh
node demos/check-package.mjs lean-rendezvous
if [[ ${1:-} == --package ]]; then
  node demos/package-build.mjs rendezvous
fi
