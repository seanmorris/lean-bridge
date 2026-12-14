#!/usr/bin/env bash
# Run one suite against the shared, pinned runtime of this same job.
set -euo pipefail
case "$1" in defaults|dependent|specializations|aliases|variants|subtype|callback-fin|callback-subtype) ;; *) exit 2 ;; esac
export LEAN_WASM_EMSDK="$PWD/.toolchains/emsdk-php-wasm"
node_bin=$(dirname "$(command -v node)")
source scripts/env.sh
export PATH="$node_bin:$PATH"
LEAN_BRIDGE_LEAN_PREFIX=$(lean --print-prefix)
CHROMIUM_PATH=$(node -p 'require("playwright").chromium.executablePath()')
export LEAN_BRIDGE_LEAN_PREFIX CHROMIUM_PATH
export LEAN_BRIDGE_PHP=/usr/bin/php LEAN_BRIDGE_COMPOSER=/usr/bin/composer
export LEAN_BRIDGE_PHP_EMSDK="$LEAN_WASM_EMSDK"
export LEAN_BRIDGE_TEST_PHP_COPIED_RUNTIME="$PWD/build/candidate-runtime/php-wasm-runtime"
export LEAN_BRIDGE_PHP_COPIED_RUNTIME="$LEAN_BRIDGE_TEST_PHP_COPIED_RUNTIME"
lean --version
node --version
"$CHROMIUM_PATH" --version
emcc --version
sha256sum "$(command -v node)" "$CHROMIUM_PATH" /usr/bin/php /usr/bin/composer build/php-wasm-host/package-lock.json build/candidate-runtime/php-wasm-runtime/runtime.json
df -h .
case "$1" in
  aliases|variants)
    node ../verifier/scripts/run-candidate-c-family-corpus.mjs "$PWD" "$GITHUB_WORKSPACE/zend-packet-$1" php-wasm "php-wasm-$1" ;;
  *)
    flags=()
    if [[ "${GITHUB_REF_NAME:-}" == "ci/vo1224-repaired-zend-signatures/${GITHUB_SHA:?}" ]]; then flags+=(--repair); fi
    node ../verifier/scripts/run-candidate-zend-direct-fin.mjs "$PWD" "$GITHUB_WORKSPACE/zend-signature-$1" "$1" "${flags[@]}" ;;
esac
