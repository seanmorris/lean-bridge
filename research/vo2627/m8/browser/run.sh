#!/usr/bin/env bash
set -euo pipefail
mode=${1:-check}
if [[ ${2:-} != --limited ]]; then
    cpus=$(python3 -c 'import os; print(",".join(map(str,sorted(os.sched_getaffinity(0))[:2])))')
    exec nice -n 15 taskset -c "$cpus" bash "$0" "$mode" --limited
fi
case "$mode" in check|install|build) ;; *) echo "Expected check, install or build" >&2; exit 2;; esac
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1
ulimit -c 0
sha256sum --quiet -c SHA256SUMS
python3 verify.py
python3 report.py | cmp - report.html
if [[ $mode == check ]]; then exit 0; fi
export TOOLS_ROOT=${TOOLS_ROOT:-/app}
export TSC_JS=${TSC_JS:-$TOOLS_ROOT/node_modules/typescript/lib/tsc.js}
export PLAYWRIGHT_BROWSERS_PATH=${PLAYWRIGHT_BROWSERS_PATH:-$TOOLS_ROOT/.toolchains/playwright}
helper=$TOOLS_ROOT/build/lean437-evidence.XExQvMwP
if [[ -z ${WEBKIT_BIN:-} && -x $helper/minibrowser ]]; then
    export WEBKIT_BIN=$helper/minibrowser
    export __EGL_VENDOR_LIBRARY_FILENAMES=$helper/deps/usr/share/glvnd/egl_vendor.d/50_mesa.json
    export WEBKIT_FORCE_COMPLEX_TEXT=1
fi
if [[ -n ${WORK:-} ]]; then
    mkdir "$WORK"
else
    WORK=$(mktemp -d "${TMPDIR:-/var/tmp}/vo2650-browser.XXXXXXXX")
    trap 'rm -rf -- "$WORK"' EXIT
fi
inputs=${BROWSER_PACKAGES:-"$PWD/packages"}
if [[ $mode == build ]]; then
    : "${TARGET:?set TARGET to the Lean browser runtime}" "${EMSDK:?set EMSDK to the browser Emscripten SDK}"
    export PATH="$EMSDK/upstream/emscripten:$PATH"
    export EM_CACHE="$WORK/emcache" EMCC_CORES=2 BINARYEN_CORES=2
    cp -a "$EMSDK/upstream/emscripten/cache" "$EM_CACHE"
    inputs=$WORK/packages
    for route in ordinary reviewed;do
        for n in 1 2; do
            producer="$WORK/producer-$route$n"
            bash build.sh "$route" "$producer" "$inputs/$route$n"
            rm -rf -- "$producer"
            test ! -e "$producer"
        done
        diff -qr "$inputs/${route}1" "$inputs/${route}2"
    done
fi
python3 verify.py "$inputs"
for route in ordinary reviewed;do
    dir=$WORK/$route
    node install.mjs "$route" "$inputs/${route}1" "$dir" "$dir-installed.json"
    cmp "evidence/$route/installed.json" "$dir-installed.json"
    node browser.mjs "$route" "$dir" "$dir-results"
    cmp "evidence/$route/results.json" "$dir-results.json"
    node guide.mjs "$dir" "$route" "$dir-page.json" "$dir-messages.json"
done
echo "Both routes matched the recorded page, React and worker results in all three engines"
