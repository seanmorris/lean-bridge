#!/usr/bin/env bash
# Reuse the engine but retain both independent builds and all five installed clients per suite.
set -euo pipefail
[[ $# == 1 ]]
case "$1" in lists|compounds|aliases|variants|recursive) ;; *) exit 2 ;; esac
node_bin=$(dirname "$(command -v node)")
source scripts/env.sh
source scripts/lean-runtime-config.sh
export PATH="$node_bin:$PATH"
LEAN_BRIDGE_LEAN_PREFIX=$(lean --print-prefix)
export LEAN_BRIDGE_LEAN_PREFIX
export LEAN_BRIDGE_JS_EMSDK="$LEAN_WASM_EMSDK"
export LEAN_BRIDGE_JS_TARGET_RUNTIME="$PWD/build/lean-runtime/$LEAN_WASM_RUNTIME_BUILD_ID"
export LEAN_BRIDGE_RUNTIME_ROOT="$PWD/build/lean-link-spike/lazy"
mkdir -p "$GITHUB_WORKSPACE/npm-fields"
dest="$GITHUB_WORKSPACE/npm-fields/$1"
verifier="$GITHUB_WORKSPACE/verifier/scripts"
mode=${FIELD_MODE:---successor}
case "$mode" in --successor|--repair) ;; *) exit 2 ;; esac
node "$verifier/run-candidate-npm-corpus.mjs" "$PWD" "$dest" npm-fields "$mode" "$1"
node "$verifier/run-successor-npm-field-clients.mjs" "$PWD" "$1" "$dest" "$mode"
