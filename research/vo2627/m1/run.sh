#!/usr/bin/env bash
# Default to offline verification. Full replay uses disposable source archives.
set -euo pipefail
if [[ ${2:-} != --limited ]]; then
  cpus=$(python3 -c 'import os; print(",".join(map(str, sorted(os.sched_getaffinity(0))[:2])))')
  exec nice -n 15 taskset -c "$cpus" bash "$0" "${1:-check}" --limited
fi
python3 -c 'import os; assert len(os.sched_getaffinity(0))<=2 and os.nice(0)>0'
export LEAN_NUM_THREADS=2 OMP_NUM_THREADS=2 MAKEFLAGS=-j2
export M1=$(cd "$(dirname "$0")" && pwd)
lab=$(realpath "$M1/../../vo2662")
verify() {
  (cd "$lab"; sha256sum --quiet -c SHA256SUMS; node check.mjs)
  (cd "$M1"; sha256sum --quiet -c SHA256SUMS; node verify.mjs; node sites.mjs; node --test negative.test.mjs)
}
verify
case "$1" in check) exit 0;; full) ;; *) echo 'Use check or full' >&2; exit 2;; esac
export REPO=${REPO:-/app}
export LEGACY=${LEGACY:-/app/build/scoped-views.TZHbJQi4/preview}
export LEAN_BRIDGE_RUNTIME_ROOT=${LEAN_BRIDGE_RUNTIME_ROOT:-/app/build/lean437-lab.BaFYjwH3/repo/build/lean-runtime/6be762c4573d467cf3159beda61a8e74cc269a36-cde3b5c909c1da0cfedf80f8b7abe7b5202dada2dd1add0d1be46b3eb2297e7d-browser}
export LEAN_BRIDGE_LAKE_RUNTIME_ROOT=${LEAN_BRIDGE_LAKE_RUNTIME_ROOT:-/app/build/vo-five.53l5gnoa/scoped/build/lean-link-spike/lazy}
export ELAN_HOME=${ELAN_HOME:-$REPO/.toolchains/elan}
export PATH=$ELAN_HOME/bin:$PATH
for dir in "$LEGACY" "$LEAN_BRIDGE_RUNTIME_ROOT" "$LEAN_BRIDGE_LAKE_RUNTIME_ROOT" "$REPO/node_modules" "$REPO/.toolchains"; do
  [[ -d "$dir" ]] || { echo "Missing $dir" >&2; exit 1; }
done
base=407abaf19be0058932e3e95365ab5f16056d6757
candidate=3f88cb9e38f60e6c6096464a1e2d04259b933792
out=$(mktemp -d /var/tmp/vo2628.XXXXXXXX)
export TMPDIR=$(mktemp -d /var/tmp/vo2628-consumers.XXXXXXXX)
trap 'rm -rf -- "$TMPDIR" "$out/engine" "$out/candidate" "$out/captured"' EXIT
echo "Fresh replay in $out"
mkdir "$out"/{engine,candidate,corpus,captured}
cd "$REPO"
mapfile -t records < <(git ls-tree --name-only "$base:docs/evidence" | grep '\.json$' | sed 's|^|docs/evidence/|')
git archive "$base" -- src schema config tests scripts patches notices nix poc integrations/dictionaries demos/lean-yaml/views demos/shared lean-toolchain flake.lock flake.nix package.json package-lock.json LICENSE containers bridge.config.json docs/type-surface.v1.json 'site/*.mjs' "${records[@]}" | tar -xf - -C "$out/engine"
git archive "$candidate" -- src schema config integrations/dictionaries lean-toolchain package.json | tar -xf - -C "$out/candidate"
for dir in "$out/engine" "$out/candidate"; do
  ln -s "$REPO/node_modules" "$dir/node_modules"
  ln -s "$REPO/.toolchains" "$dir/.toolchains"
done
cd "$out/engine"
export ELAN_TOOLCHAIN=$(cat lean-toolchain)
export LEAN_BRIDGE_LEAN_PREFIX=$(lean --print-prefix)
export LEAN_BRIDGE_LEAN=$LEAN_BRIDGE_LEAN_PREFIX/bin/lean
[[ $(lean --githash) == 6be762c4573d467cf3159beda61a8e74cc269a36 ]]
export LEAN_BRIDGE_GENERIC_RECORD_PROFILES=c LEAN_BRIDGE_REVIEWED_INSTANTIATION_PROFILES=c
export LEAN_BRIDGE_LAKE_WASM_TEST=1 LEAN_BRIDGE_REVIEWED_INSTANTIATION_NPM_TEST=1
export LEAN_BRIDGE_RETAINED_CONTRACTS=deferred
node "$M1/corpus.mjs" "$out/corpus" a b reverse import extra
(cd "$out/candidate"; node "$M1/corpus.mjs" "$out/corpus" candidate)
node "$M1/pins.mjs" "$out/pins" "$out/corpus/a"
diff -qr "$M1/v1/control" "$out/pins"
node "$M1/collect-corpus.mjs" "$out" "$out/results"
node "$M1/sites.mjs" "$out/corpus/a"
(cd "$LEGACY"; sha256sum --quiet -c SHA256SUMS; node run.mjs > "$out/old.log" 2>&1; sha256sum --quiet -c SHA256SUMS)
node "$M1/legacy.mjs" "$out/results"
bash integrations/dictionaries/check.sh > "$out/dict.tap" 2>&1
export M1_CAPTURE="$out/captured"
node --import "$M1/observe.mjs" --test --test-concurrency=1 --test-name-pattern='installed npm packages carry|relocated source-free native packages construct and|independently reviewed (C|npm)|malformed, misplaced|native types accept|component metadata refuses|provenance arguments carry|review that drops|recursive checked-record review keeps|recursive checked-record controls' tests/{generic-records,reviewed-instantiations,recursive-checked-records}.test.mjs > "$out/installed.tap" 2>&1
for route in generic-records reviewed-instantiations; do
  for host in c npm; do cp "build/$route/$host.json" "$M1_CAPTURE/$route-$host.json"; done
done
node "$M1/collect-packages.mjs" "$out" "$out/results" ordinary/npm ordinary/c reviewed/npm reviewed/c
node "$M1/finish.mjs" "$out" "$out/results"
node "$M1/verify.mjs" "$out/results"
verify
