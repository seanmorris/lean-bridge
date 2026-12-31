#!/usr/bin/env bash
# Use a prepared, independent engine tree. Never write baseline evidence on replay.
set -euo pipefail
lab=$(cd "$(dirname "$0")" && pwd)
mode=${1:-core}
case "$mode" in core|installed|views|all) ;; *) echo "Expected core, installed, views or all" >&2; exit 2;; esac
# Derive the allowed pair before doing any compilation. All children inherit both limits.
if [[ ${2:-} != --pinned ]]; then
  cpus=$(python3 -c 'import os; print(",".join(map(str,sorted(os.sched_getaffinity(0))[:2])))')
  exec nice -n 15 taskset -c "$cpus" bash "$lab/run.sh" "$mode" --pinned
fi
python3 -c 'import os; assert len(os.sched_getaffinity(0))<=2 and os.nice(0)>0'
export LEAN_NUM_THREADS=2 OMP_NUM_THREADS=2 MAKEFLAGS=-j2
export TMPDIR=$(mktemp -d /var/tmp/vo2662.XXXXXXXX)
trap 'rm -rf -- "$TMPDIR"' EXIT
out=$(mktemp -d "${OUT_PARENT:-/var/tmp}/vo2662-results.XXXXXXXX")
echo "Results in $out"
cd "${ENGINE:?Set ENGINE to the isolated 407abaf source tree}"
export ELAN_TOOLCHAIN=$(cat lean-toolchain)
export LEAN_BRIDGE_LEAN_PREFIX=$(lean --print-prefix)
export LEAN_BRIDGE_LEAN=$LEAN_BRIDGE_LEAN_PREFIX/bin/lean
[[ $(lean --githash) == 6be762c4573d467cf3159beda61a8e74cc269a36 ]]
if [[ $mode == core || $mode == all ]]; then
  node "$lab/probe.mjs" "$out"
  mkdir "$TMPDIR/facts"
  cp integrations/dictionaries/Portable.lean "$lab/"{Corpus,Facts}.lean "$TMPDIR/facts/"
  (
    cd "$TMPDIR/facts"
    export LEAN_PATH=$PWD
    lean -o Portable.olean Portable.lean
    lean -o Corpus.olean Corpus.lean
    lean Facts.lean | node -e 'console.log(JSON.stringify(JSON.parse(require("fs").readFileSync(0)),null,2))'
  ) > "$out/facts.json"
  node "$lab/compare.mjs" "$out/facts.json" > "$out/choices.json"
  node "$lab/profiles.mjs" "$out" > "$out/profiles.json"
  bash integrations/dictionaries/check.sh > "$out/dictionaries.tap" 2>&1
  node "$lab/compile.mjs" > "$out/compile.json"
  node "$lab/transport.mjs" > "$out/transport.json"
fi
if [[ $mode == views || $mode == all ]]; then
  node "$lab/views.mjs" "${VIEW_PACKAGES:?Set VIEW_PACKAGES to the unpacked preview packages directory}" > "$out/views.json"
fi
if [[ $mode == installed || $mode == all ]]; then
  : "${LEAN_BRIDGE_RUNTIME_ROOT:?Set the browser SDK directory}"
  : "${LEAN_BRIDGE_LAKE_RUNTIME_ROOT:?Set the lazy runtime directory}"
  export LEAN_BRIDGE_GENERIC_RECORD_PROFILES=c LEAN_BRIDGE_REVIEWED_INSTANTIATION_PROFILES=c
  export LEAN_BRIDGE_LAKE_WASM_TEST=1 LEAN_BRIDGE_REVIEWED_INSTANTIATION_NPM_TEST=1
  export LEAN_BRIDGE_RETAINED_CONTRACTS=deferred
  node --test --test-concurrency=1 --test-name-pattern='installed npm packages carry|relocated source-free native packages construct and|independently reviewed (C|npm)|malformed, misplaced|native types accept|component metadata refuses|provenance arguments carry|review that drops|recursive checked-record review keeps|recursive checked-record controls' tests/{generic-records,reviewed-instantiations,recursive-checked-records}.test.mjs > "$out/installed.tap" 2>&1
  for route in generic-records reviewed-instantiations; do
    for host in c npm; do cp "build/$route/$host.json" "$out/$route-$host.json"; done
  done
  LEAN_BRIDGE_NATIVE_GRAPH_PACKAGE_TEST=1 node --test --test-concurrency=1 --test-name-pattern='installed npm recursive copies|prepared recursive C and C\+\+|native recursive transport authenticates|recursive public C/C\+\+' tests/{component-recursive,native-graph-package,native-recursive-transport}.test.mjs > "$out/recursive.tap" 2>&1
  cp build/recursive/npm/report.json "$out/recursive-npm.json"
  cp build/recursive/c-family.json "$out/recursive-c-family.json"
fi
node "$lab/check.mjs" "$out" "$mode"
