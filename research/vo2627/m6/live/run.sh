#!/usr/bin/env bash
set -euo pipefail
mode=${1:-check}
if [[ ${2:-} != --limited ]]; then
  cpus=$(python3 -c 'import os; print(",".join(map(str,sorted(os.sched_getaffinity(0))[:2])))')
  exec nice -n 15 taskset -c "$cpus" bash "$0" "$mode" --limited
fi
python3 -c 'import os; assert len(os.sched_getaffinity(0))<=2 and os.nice(0)>0'
unset M4
export LEAN_NUM_THREADS=2 OMP_NUM_THREADS=2 MAKEFLAGS=-j2
cd "$(dirname "$0")"
case "$mode" in check|install|measure|build) ;; *) echo 'Use check, install, measure or build' >&2; exit 2;; esac
sha256sum --quiet -c SHA256SUMS
bash ../run.sh check --limited
node verify.mjs | cmp - times.md
if [[ $mode == check ]]; then echo "Verified Linux View evidence"; exit 0; fi
tmp=$(mktemp -d /var/tmp/vo2633.XXXXXXXX)
trap 'rm -rf -- "$tmp"' EXIT
tsc=${TSC_JS:-$(node -p 'require.resolve("typescript/lib/tsc.js")')}
inputs=${VIEWS:-$PWD/packages}
copies=${DICTIONARIES:-$PWD/../../m5/packages}
runs=(ordinary1 reviewed1)
if [[ $mode == build ]]; then
  export ELAN_HOME=${ELAN_HOME:-/app/.toolchains/elan}
  export PATH="$ELAN_HOME/bin:$PATH"
  export ELAN_TOOLCHAIN=leanprover/lean4:v4.37.1
  runs+=(ordinary2 reviewed2)
  inputs="$tmp/views"
  copies="$tmp/copies"
  mkdir "$inputs" "$copies"
  for run in "${runs[@]}"; do
    route=${run%?}
    work="$tmp/source-$run"
    node ../../m2/compile.mjs "$work"
    node ../../m2/verify.mjs "$work"
    node ../../m5/build.mjs "$route" "$work" "$tmp/$route-base"
    cmp "../../m5/evidence/$route/release.json" "$tmp/$route-base/release.json"
    node lower.mjs "$route" "$work"
    node package.mjs "$work" "$inputs/$run"
    mv "$tmp/$route-base" "$copies/$run"
    rm -rf -- "$work"
    test ! -e "$work"
  done
  for route in ordinary reviewed; do
    diff -qr "$inputs/${route}1" "$inputs/${route}2"
    diff -qr "$copies/${route}1" "$copies/${route}2"
  done
fi
for run in "${runs[@]}"; do
  route=${run%?}
  cmp "evidence/$route/release.json" "$inputs/$run/release.json"
  node install.mjs "$route" "$copies/$run" "$inputs/$run" "$tmp/$run" "$tsc"
  cmp "evidence/$route/results.json" "$tmp/$run/results.json"
done
if [[ $mode == measure ]]; then
  for run in ordinary1 reviewed1 reviewed2 ordinary2; do
    route=${run%?}
    batch=${run: -1}
    node "$tmp/${route}1/bench.mjs" "$batch" > "$tmp/$route-batch$batch.json"
  done
  node verify.mjs "$tmp"
fi
sha256sum --quiet -c SHA256SUMS
echo "Verified Linux Views $mode"
