#!/usr/bin/env bash
# Rebuild the compact hosted/consumer evidence from six original uploads, without rebuilding Lean.
set -euo pipefail
if (( $# != 3 )); then
  echo 'Usage: bash scripts/replay-successor-php-wasm-pair.sh CLEAN_PRODUCT_CHECKOUT PHP_WASM_TARBALL NEW_EVIDENCE_DIRECTORY' >&2
  exit 2
fi
candidate=$(realpath "$1")
engine=$(realpath "$2")
mkdir -- "$3"
out=$(realpath "$3")
verifier=$(cd -- "$(dirname -- "$0")" && pwd)
for suite in aliases variants collections compounds callables structured-callables; do
  case "$suite" in
    aliases|variants) script=zend-packets; selection=("$suite") ;;
    collections) script=php-wasm-fields; selection=() ;;
    *) script=php-wasm-corpus; selection=("php-wasm-$suite") ;;
  esac
  node "$verifier/replay-candidate-$script.mjs" --successor 48931390576 150494256904 \
    "$candidate" "${selection[@]}" "$out/php-wasm-$suite.json"
  node "$verifier/check-successor-php-wasm-install.mjs" --successor "$suite" \
    "$candidate" "$engine" "$out/install-$suite.json"
done
node "$verifier/assemble-successor-php-wasm-corpus.mjs" "$out" "$out/php-wasm-corpus-hosted.json"
