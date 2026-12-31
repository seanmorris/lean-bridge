#!/usr/bin/env bash
# Prepare the same Lean exports and validate the exact M5 and M6 releases.
set -euo pipefail
cd "$(dirname "$0")"
root=$1
route=$2
work="$root/compiler"
mkdir "$root"
node ../../m2/compile.mjs "$work"
node ../../m2/verify.mjs "$work"
node ../../m5/build.mjs "$route" "$work" "$root/$route-base"
cmp "../../m5/evidence/$route/release.json" "$root/$route-base/release.json"
node ../../m6/live/lower.mjs "$route" "$work"
node ../../m6/live/package.mjs "$work" "$root/live"
cmp "../../m6/live/evidence/$route/release.json" "$root/live/release.json"
