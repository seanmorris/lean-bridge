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
export REPO=${REPO:-/app}
cd "$(dirname "$0")"
case "$mode" in check|install|build|legacy|full) ;; *) echo 'Use check, install, build, legacy or full' >&2; exit 2;; esac
sha256sum --quiet -c SHA256SUMS
bash ../m3/run.sh check --limited
node verify.mjs
if [[ $mode == check ]]; then exit 0; fi
tmp=$(mktemp -d /var/tmp/vo2665.XXXXXXXX)
trap 'rm -rf -- "$tmp"' EXIT
export ELAN_HOME=${ELAN_HOME:-$REPO/.toolchains/elan}
export PATH="$ELAN_HOME/bin:$PATH"
export ELAN_TOOLCHAIN=leanprover/lean4:v4.37.1
if [[ $mode == full || $mode == legacy ]]; then
  bash legacy.sh "$tmp/baseline"
  if [[ $mode == legacy ]]; then exit 0; fi
fi
tsc=${TSC_JS:-$(node -p 'require.resolve("typescript/lib/tsc.js")')}
if [[ $mode == install ]]; then
  inputs=${PACKAGES:-$PWD/packages}
  runs=(ordinary1 reviewed1)
else
  inputs="$tmp/archives"
  mkdir "$inputs"
  runs=(ordinary1 reviewed1 ordinary2 reviewed2)
  for run in "${runs[@]}"; do
    producer="$tmp/source-$run"
    node ../m2/compile.mjs "$producer"
    node ../m2/verify.mjs "$producer"
    node build.mjs "${run%?}" "$producer" "$inputs/$run"
    rm -rf -- "$producer"
    test ! -e "$producer"
  done
  for route in ordinary reviewed; do
    diff -qr "$inputs/${route}1" "$inputs/${route}2"
  done
fi
for run in "${runs[@]}"; do
  route=${run%?}
  pin="evidence/$route/release.json"
  cmp "$pin" "$inputs/$run/release.json"
  cmp "evidence/$route/sizes.txt" "$inputs/$run/sizes.txt"
  node install.mjs "$route" "$inputs/$run" "$tmp/$run" "$pin" "$tsc"
  cmp "evidence/$route/results.json" "$tmp/$run/results.json"
done
if [[ $mode != install ]]; then
  node negative.mjs "$inputs" "$tmp/controls" "$tmp/negative.json"
  cmp evidence/negative.json "$tmp/negative.json"
fi
sha256sum --quiet -c SHA256SUMS
echo "Verified M4 $mode replay"
