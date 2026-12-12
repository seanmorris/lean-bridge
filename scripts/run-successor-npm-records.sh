#!/usr/bin/env bash
# The original product builds each route twice. Retain those bytes alongside the stock installs.
set -euo pipefail
[[ $# == 1 ]]
node_bin=$(dirname "$(command -v node)")
source scripts/env.sh
export PATH="$node_bin:$PATH"
export LEAN_BRIDGE_LAKE_RUNTIME_ROOT="$PWD/build/lean-link-spike/lazy"
case "$1" in
  direct-proof)
    bash scripts/run-direct-proof-erasure-npm-ci.sh
    folder="$PWD/build/direct-proof-erasure-npm-ci"
    ;;
  nested-records)
    env -u LEAN_BRIDGE_LAKE_RUNTIME_ROOT bash scripts/run-nested-checked-record-browser-ci.sh "$LEAN_BRIDGE_LAKE_RUNTIME_ROOT"
    folder="$PWD/build/nested-checked-record-browser-ci"
    ;;
  *) exit 2 ;;
esac
node ../verifier/scripts/run-successor-npm-record-clients.mjs "$PWD" "$1" "$folder" "${FIELD_MODE:---successor}"
