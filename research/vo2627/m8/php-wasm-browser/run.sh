#!/usr/bin/env bash
# Replay the PHP-Wasm evidence in Chromium.
#   bash run.sh check    check the recorded evidence. Needs Node only.
#   bash run.sh replay   install both routes from their archives and run
#                        every caller again inside PHP-Wasm in headless
#                        Chromium.
# A replay reads these from the environment:
#   ARCHIVES    the directory that holds ordinary1 and reviewed1, each with
#               sdk.tgz and release.json, and runtime.tgz.
#               Default /app/build/vo2642-php-wasm/archives.
#   PHP_WASM    the directory of the php-wasm 0.1.0 npm package.
#   TOOLS_ROOT  the directory whose node_modules holds Playwright. Default /app.
#   PLAYWRIGHT_BROWSERS_PATH  where Playwright's Chromium is installed. A
#               value without the Chromium this Playwright wants is replaced
#               by TOOLS_ROOT/.toolchains/playwright, which is also the default.
#   NODE        the Node executable. Default node.
#   WORK        where to install. Default a new directory under /var/tmp,
#               removed afterwards. Two installed packages need 25 MB.
# No server is started and no port is opened. Chromium keeps its profile in
# a directory under /tmp that the replay removes.
set -euo pipefail
mode=${1:-check}
if [[ ${2:-} != --limited ]]; then
  cpus=$(python3 -c 'import os; print(",".join(map(str,sorted(os.sched_getaffinity(0))[:2])))')
  exec nice -n 15 taskset -c "$cpus" bash "$0" "$mode" --limited
fi
python3 -c 'import os; assert len(os.sched_getaffinity(0))<=2 and os.nice(0)>0'
cd "$(dirname "$0")"
case "$mode" in check|replay) ;; *) echo 'Use check or replay' >&2; exit 2;; esac
node=${NODE:-node}
sha256sum --quiet -c SHA256SUMS
# The Node record is the reference. It must verify before this one can.
(cd ../php-wasm && sha256sum --quiet -c SHA256SUMS && "$node" verify.mjs > /dev/null)
"$node" verify.mjs
if [[ $mode == check ]]; then exit 0; fi
archives=${ARCHIVES:-/app/build/vo2642-php-wasm/archives}
: "${PHP_WASM:?Set PHP_WASM to the directory of the php-wasm 0.1.0 npm package}"
export PHP_WASM TOOLS_ROOT=${TOOLS_ROOT:-/app}
# Some containers preset this variable to the browsers of another Playwright.
# Ask this Playwright where its Chromium would be, and look there.
has_chromium() {
  PLAYWRIGHT_BROWSERS_PATH=$1 "$node" -e 'const { createRequire } = require("node:module");
const path = createRequire(process.argv[1] + "/package.json")("playwright").chromium.executablePath();
process.exit(require("node:fs").existsSync(path) ? 0 : 1);' "$TOOLS_ROOT"
}
browsers=${PLAYWRIGHT_BROWSERS_PATH:-$TOOLS_ROOT/.toolchains/playwright}
has_chromium "$browsers" || browsers=$TOOLS_ROOT/.toolchains/playwright
has_chromium "$browsers" || { echo "No Chromium for this Playwright under $browsers" >&2; exit 2; }
export PLAYWRIGHT_BROWSERS_PATH=$browsers
if [[ -n ${WORK:-} ]]; then
  work=$WORK
  mkdir "$work"
else
  work=$(mktemp -d /var/tmp/vo2651-php-wasm-browser.XXXXXXXX)
fi
# A short path: Chromium puts a socket under it.
profile=$(mktemp -d /tmp/vo2651-web.XXXXXX)
# Only the two directories this run made itself are removed. /tmp can be
# shared with other containers, and another run's profile looks the same.
cleanup() { rm -rf -- "$profile"; if [[ -z ${WORK:-} ]]; then rm -rf -- "$work"; fi; }
trap cleanup EXIT
export TMPDIR=$profile PYTHONDONTWRITEBYTECODE=1
ulimit -c 0
mkdir "$work/records"
for route in ordinary reviewed; do
  python3 ../php-wasm/install.py "$route" "$archives/${route}1" "$archives/runtime.tgz" "$work/sdk-$route" > /dev/null
  "$node" run.mjs "$route" "$work/sdk-$route/package" "$archives/${route}1/release.json" "$work/records"
done
"$node" verify.mjs evidence "$work/records"
sha256sum --quiet -c SHA256SUMS
echo "Verified PHP-Wasm in Chromium: $mode"
