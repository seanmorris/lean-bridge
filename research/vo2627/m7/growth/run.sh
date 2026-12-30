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
case "$mode" in check|build) ;; *) echo 'Use check or build' >&2; exit 2;; esac
sha256sum --quiet -c SHA256SUMS
bash ../../m4/run.sh check --limited
node verify.mjs
if [[ $mode == check ]]; then exit 0; fi
tmp=$(mktemp -d /var/tmp/vo2678.XXXXXXXX)
trap 'rm -rf -- "$tmp"' EXIT
export ELAN_HOME=${ELAN_HOME:-/app/.toolchains/elan}
export PATH="$ELAN_HOME/bin:$PATH"
export ELAN_TOOLCHAIN=leanprover/lean4:v4.37.1
for route in ordinary reviewed; do
  producer="$tmp/source-$route"
  node ../../m2/compile.mjs "$producer"
  node ../../m2/verify.mjs "$producer"
  node ../../m4/build.mjs "$route" "$producer" "$tmp/$route"
  node stage.mjs "$tmp" "$route"
  cmp "evidence/$route.json" "$tmp/$route.json"
  rm -rf -- "$producer"
  test ! -e "$producer"
done
node verify.mjs "$tmp"
for route in ordinary reviewed; do
  (
    cd "$tmp/test-$route"
    cc -std=c11 -O1 -Wall -Wextra -pedantic -Werror consumer.c probe.o -lm -ldl -lrt -lpthread -o consumer
    ./consumer
    node consumer.mjs
  ) > "$tmp/results.jsonl"
  cmp evidence/results.jsonl "$tmp/results.jsonl"
done
sha256sum --quiet -c SHA256SUMS
echo "Growth controls passed on ordinary and reviewed components"
