#!/usr/bin/env bash
# Keep the three independent suites in one toolchain job, without sharing product builds.
set -euo pipefail
suite=${1:?expected ticket, tariff or application-callbacks}
arguments=()
case "$suite" in
  ticket) entry=run-candidate-npm-ticket.mjs ;;
  tariff) entry=run-candidate-npm-tariff.mjs ;;
  application-callbacks) entry=run-candidate-npm-tariff.mjs; arguments+=(application-callbacks) ;;
  *) exit 2 ;;
esac
verifier="$GITHUB_WORKSPACE/verifier/scripts"
mode=${EXCHANGE_MODE:---successor}
named_mode=()
case "$mode" in
  --repair) named_mode+=(--repair) ;;
  --successor) ;;
  *) exit 2 ;;
esac
if [[ $# == 2 && $2 == --preflight ]]; then
  node "$verifier/$entry" "$mode" "$PWD" --preflight "${arguments[@]}"
  exec node "$verifier/run-successor-npm-exchange-named.mjs" "${named_mode[@]}" "$PWD" "$suite" --preflight
fi
[[ $# == 1 ]]
node_bin=$(dirname "$(command -v node)")
source scripts/env.sh
source scripts/lean-runtime-config.sh
export PATH="$node_bin:$PATH"
LEAN_BRIDGE_LEAN_PREFIX=$(lean --print-prefix)
export LEAN_BRIDGE_LEAN_PREFIX
export LEAN_BRIDGE_JS_EMSDK="$LEAN_WASM_EMSDK"
export LEAN_BRIDGE_JS_TARGET_RUNTIME="$PWD/build/lean-runtime/$LEAN_WASM_RUNTIME_BUILD_ID"
export LEAN_BRIDGE_RUNTIME_ROOT="$PWD/build/lean-link-spike/lazy"
mkdir -p "$GITHUB_WORKSPACE/npm-exchange"
dest="$GITHUB_WORKSPACE/npm-exchange/$suite"
node "$verifier/$entry" "$mode" "$PWD" "$dest" "${arguments[@]}"
node "$verifier/run-successor-npm-exchange-named.mjs" "${named_mode[@]}" "$PWD" "$suite" "$dest"
