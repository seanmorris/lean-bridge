#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
export TOOLS_ROOT=${TOOLS_ROOT:-/app}
export TSC_JS=${TSC_JS:-$TOOLS_ROOT/node_modules/typescript/lib/tsc.js}
export PLAYWRIGHT_BROWSERS_PATH=${PLAYWRIGHT_BROWSERS_PATH:-$TOOLS_ROOT/.toolchains/playwright}
where=${BROWSER_PACKAGES:-$PWD/../browser/packages}
out=$(realpath -m "${1:?output folder}")
mkdir "$out"
tmp=$(mktemp -d /var/tmp/vo2651-browser.XXXXXXXX)
trap 'rm -rf -- "$tmp"' EXIT
python3 ../browser/verify.py "$where"
for route in ordinary reviewed; do
    client=$tmp/$route
    node ../browser/install.mjs "$route" "$where/${route}1" "$client" "$client-installed.json"
    cmp "../browser/evidence/$route/installed.json" "$client-installed.json"
    node stage.mjs "$client" "$tmp/run.mjs"
    node "$tmp/run.mjs" "$route" "$client" "$client-run"
    cmp "../browser/evidence/$route/results.json" "$client-run.json"
    cp "$client-run-times.json" "$out/$route.json"
done
