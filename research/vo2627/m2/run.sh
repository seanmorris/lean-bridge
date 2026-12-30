#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mode=${1:-check}
if [[ ${2:-} != --limited ]]; then
  cpus=$(python3 -c 'import os; print(",".join(map(str,sorted(os.sched_getaffinity(0))[:2])))')
  exec nice -n 15 taskset -c "$cpus" bash ./run.sh "$mode" --limited
fi
python3 -c 'import os; assert len(os.sched_getaffinity(0))<=2 and os.nice(0)>0'
export LEAN_NUM_THREADS=2 OMP_NUM_THREADS=2 MAKEFLAGS=-j2
case "$mode" in check|full) ;; *) echo "Use check or full" >&2; exit 2;; esac
sha256sum --quiet -c SHA256SUMS
bash ../m1/run.sh check --limited
node --test --test-concurrency=1 graph.test.mjs diagnose.test.mjs
if [[ $mode == full ]]; then
  if [[ -z ${ELAN_HOME:-} && -x /app/.toolchains/elan/bin/lean ]]; then
    export ELAN_HOME=/app/.toolchains/elan
  fi
  if [[ -n ${ELAN_HOME:-} ]]; then export PATH="$ELAN_HOME/bin:$PATH"; fi
  export ELAN_TOOLCHAIN=leanprover/lean4:v4.37.1
  tmp=$(mktemp -d /var/tmp/vo2631.XXXXXXXX)
  trap 'rm -rf -- "$tmp"' EXIT
  for run in one two; do
    node compile.mjs "$tmp/$run"
    node verify.mjs "$tmp/$run"
  done
  for artifact in compiler.json inputs.json Portable.olean Corpus.olean Cases.olean; do
    cmp "$tmp/one/$artifact" "$tmp/two/$artifact"
  done
  echo 'Independent compiler runs agree byte for byte'
else
  node verify.mjs
fi
sha256sum --quiet -c SHA256SUMS
