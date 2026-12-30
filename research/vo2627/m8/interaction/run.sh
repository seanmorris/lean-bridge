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
for iteration in 1 2 3; do
  for route in ordinary reviewed; do
    client=$tmp/$route-$iteration
    node ../browser/install.mjs "$route" "$where/${route}1" "$client" "$client-installed.json"
    cmp "../browser/evidence/$route/installed.json" "$client-installed.json"
    node run.mjs "$route" "$client" "$client-results.json"
  done
done
python3 - "$tmp" "$out" <<'END'
import sys, json
from pathlib import Path
source, out = map(Path,sys.argv[1:])
for route in ("ordinary","reviewed"):
    sessions = []
    for iteration in (1,2,3):
        sessions.extend(json.loads((source/f"{route}-{iteration}-results.json").read_text()))
    (out/f"{route}.json").write_text(json.dumps(sessions,indent=2)+"\n")
END
