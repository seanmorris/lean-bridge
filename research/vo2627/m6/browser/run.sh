#!/usr/bin/env bash
set -euo pipefail
mode=${1:-check}
if [[ ${2:-} != --limited ]]; then
  cpus=$(python3 -c 'import os; print(",".join(map(str,sorted(os.sched_getaffinity(0))[:2])))')
  exec nice -n 15 taskset -c "$cpus" bash "$0" "$mode" --limited
fi
python3 -c 'import os; assert len(os.sched_getaffinity(0))<=2 and os.nice(0)>0'
ulimit -c 0
cd "$(dirname "$0")"
case "$mode" in check|install|browser) ;; *) echo 'Use check, install or browser' >&2; exit 2;; esac
sha256sum --quiet -c SHA256SUMS
bash ../live/run.sh check --limited
bash yaml/run.sh check --limited
node verify.mjs
node report.mjs | cmp - report.html
if [[ $mode == check ]]; then echo 'Verified browser evidence'; exit 0; fi

export TOOLS_ROOT=${TOOLS_ROOT:-/app}
export PLAYWRIGHT_BROWSERS_PATH=${PLAYWRIGHT_BROWSERS_PATH:-$TOOLS_ROOT/.toolchains/playwright}
tsc=${TSC_JS:-$TOOLS_ROOT/node_modules/typescript/lib/tsc.js}
# The local WebKit distribution ships Mesa separately. Other hosts can
# use their Playwright default or supply their own WEBKIT_BIN.
helper=$TOOLS_ROOT/build/lean437-evidence.XExQvMwP
if [[ -z ${WEBKIT_BIN:-} && -x $helper/minibrowser ]]; then
  export WEBKIT_BIN=$helper/minibrowser
  export __EGL_VENDOR_LIBRARY_FILENAMES=$helper/deps/usr/share/glvnd/egl_vendor.d/50_mesa.json
  export WEBKIT_FORCE_COMPLEX_TEXT=1
fi
inputs=${BROWSER_PACKAGES:-$PWD/packages}
tmp=$(mktemp -d /var/tmp/vo2679.XXXXXXXX)
trap 'rm -rf -- "$tmp"' EXIT
for route in ordinary reviewed; do
  for n in 1 2; do
    node --input-type=module -e 'import {build} from "./package.mjs"; build(...process.argv.slice(1))' \
      "$route" "$inputs/$route" "$tmp/producer" "$tmp/$route-$n"
    rm -rf -- "$tmp/producer"
    test ! -e "$tmp/producer"
    cmp "evidence/$route/release.json" "$tmp/$route-$n/release.json"
  done
  diff -qr "$tmp/$route-1" "$tmp/$route-2"
  diff -qr "$tmp/$route-1" "$inputs/$route/generated"
  node install.mjs "$route" "$inputs/$route" "$tmp/$route-1" "$tmp/$route" "$tsc"
  cmp "evidence/$route/installed.json" "$tmp/$route/installed.json"
  if [[ $mode == browser ]]; then
    node run-browser.mjs "$route" "$tmp/$route" "$tmp/$route.json"
  fi
done
if [[ $mode == browser ]]; then node verify.mjs "$tmp"; fi
sha256sum --quiet -c SHA256SUMS
echo "Verified browser companions $mode"
