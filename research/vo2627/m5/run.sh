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
case "$mode" in check|install|build) ;; *) echo 'Use check, install or build' >&2; exit 2;; esac
sha256sum --quiet -c SHA256SUMS
bash ../m4/run.sh check --limited
node verify.mjs
if [[ $mode == check ]]; then exit 0; fi
tmp=$(mktemp -d /var/tmp/vo2666.XXXXXXXX)
trap 'rm -rf -- "$tmp"' EXIT
export ELAN_HOME=${ELAN_HOME:-$REPO/.toolchains/elan}
export PATH="$ELAN_HOME/bin:$PATH"
export ELAN_TOOLCHAIN=leanprover/lean4:v4.37.1
node yaml.mjs "$tmp/yaml.json"
cmp evidence/yaml.json "$tmp/yaml.json"
if [[ $mode == build ]]; then
  bash ../../../integrations/dictionaries/check.sh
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
  cmp evidence/facts.json "$inputs/$run/facts.json"
  cmp evidence/dictionary.json "$inputs/$run/dictionary.json"
  node install.mjs "$route" "$inputs/$run" "$tmp/$run" "$pin" "$tsc"
  cmp "evidence/$route/results.json" "$tmp/$run/results.json"
done
node negative.mjs "$inputs" "$tmp" "$tmp/negative.json"
cmp evidence/negative.json "$tmp/negative.json"
sha256sum --quiet -c SHA256SUMS
echo "Verified M5 $mode replay"
