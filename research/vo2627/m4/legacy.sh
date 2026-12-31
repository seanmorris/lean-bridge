#!/usr/bin/env bash
# Capture unmodified pre-M4 archives at the original cleanup boundary.
set -euo pipefail
unset M4
export M1=$(cd "$(dirname "$0")/../m1" && pwd)
out=$(realpath "$1")
mkdir "$out"
mkdir "$out"/{engine,captured}
export TMPDIR="$out/tmp"
mkdir "$TMPDIR"
export REPO=${REPO:-/app}
export LEAN_BRIDGE_RUNTIME_ROOT=${LEAN_BRIDGE_RUNTIME_ROOT:-/app/build/lean437-lab.BaFYjwH3/repo/build/lean-runtime/6be762c4573d467cf3159beda61a8e74cc269a36-cde3b5c909c1da0cfedf80f8b7abe7b5202dada2dd1add0d1be46b3eb2297e7d-browser}
export LEAN_BRIDGE_LAKE_RUNTIME_ROOT=${LEAN_BRIDGE_LAKE_RUNTIME_ROOT:-/app/build/vo-five.53l5gnoa/scoped/build/lean-link-spike/lazy}
export ELAN_HOME=${ELAN_HOME:-$REPO/.toolchains/elan}
export PATH=$ELAN_HOME/bin:$PATH
base=407abaf19be0058932e3e95365ab5f16056d6757
cd "$REPO"
mapfile -t records < <(git ls-tree --name-only "$base:docs/evidence" | grep '\.json$' | sed 's|^|docs/evidence/|')
git archive "$base" -- src schema config tests scripts patches notices nix poc integrations/dictionaries demos/lean-yaml/views demos/shared lean-toolchain flake.lock flake.nix package.json package-lock.json LICENSE containers bridge.config.json docs/type-surface.v1.json 'site/*.mjs' "${records[@]}" | tar -xf - -C "$out/engine"

ln -s "$REPO/node_modules" "$out/engine/node_modules"
ln -s "$REPO/.toolchains" "$out/engine/.toolchains"
cd "$out/engine"
export ELAN_TOOLCHAIN=$(cat lean-toolchain)
export LEAN_BRIDGE_LEAN_PREFIX=$(lean --print-prefix)
export LEAN_BRIDGE_LEAN=$LEAN_BRIDGE_LEAN_PREFIX/bin/lean
[[ $(lean --githash) == 6be762c4573d467cf3159beda61a8e74cc269a36 ]]
export LEAN_BRIDGE_GENERIC_RECORD_PROFILES=c LEAN_BRIDGE_REVIEWED_INSTANTIATION_PROFILES=c
export LEAN_BRIDGE_LAKE_WASM_TEST=1 LEAN_BRIDGE_REVIEWED_INSTANTIATION_NPM_TEST=1
export LEAN_BRIDGE_RETAINED_CONTRACTS=deferred
export M1_CAPTURE="$out/captured"
node --import "$M1/observe.mjs" --test --test-concurrency=1 --test-name-pattern='installed npm packages carry|relocated source-free native packages construct and|independently reviewed (C|npm)' tests/{generic-records,reviewed-instantiations}.test.mjs > "$out/installed.tap" 2>&1
for route in generic-records reviewed-instantiations; do
  for host in c npm; do
    cmp "build/$route/$host.json" "$M1/../../vo2662/evidence/$route-$host.json"
  done
done
node "$M1/../m4/recapture.mjs" "$out"
node "$M1/../m4/legacy-check.mjs" "$out" "$out/captured" "$out/verified.json"
cmp "$M1/../m4/evidence/legacy.json" "$out/verified.json"
