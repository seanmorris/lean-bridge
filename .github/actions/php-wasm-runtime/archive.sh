#!/usr/bin/env bash
# Only same-run consumers share this runtime. Keep release builds independent.
set -euo pipefail
export LEAN_WASM_PROJECT_ROOT="$PWD"
export LEAN_WASM_RUNTIME_PROFILE=browser
export LEAN_WASM_RUNTIME_VARIANT=php-wasm-3.1.68
export LEAN_WASM_ARTIFACT_TARGET=php-wasm-emscripten-3.1.68
# shellcheck source=scripts/lean-runtime-config.sh
source scripts/lean-runtime-config.sh
target="build/lean-runtime/$LEAN_WASM_RUNTIME_BUILD_ID"
archive="$RUNNER_TEMP/php-wasm-runtime/runtime.tar.gz"
log=build/php-wasm-runtime.log

check_inputs() {
  test "$(<"$target/source/.lean-wasm-patched")" = "$LEAN_WASM_LEAN_COMMIT $LEAN_WASM_PATCH_SET_SHA browser"
  test -s "$target/cmake/include/lean/version.h"
  test -s "$target/cmake/libuv/src/libuv/include/uv.h"
  test -s "$target/cmake/lib/lean/libInit.a"
  test -s "$target/cmake/lib/lean/libleanrt.a"
  test -s "$target/source/LICENSE"
  test -s "$log"
}

case "$1" in
  pack)
    check_inputs
    mkdir -p "$(dirname "$archive")"
    tar -czf "$archive" "$log" \
      "$target/source/.lean-wasm-patched" "$target/source/LICENSE" "$target/source/src/include" \
      "$target/cmake/include" "$target/cmake/libuv/src/libuv/include" \
      "$target/cmake/lib/lean/libInit.a" "$target/cmake/lib/lean/libleanrt.a"
    digest=$(sha256sum "$archive")
    echo "sha256=${digest%% *}" >> "$GITHUB_OUTPUT"
    ;;
  restore)
    [[ "$PHP_RUNTIME_SHA256" =~ ^[0-9a-f]{64}$ ]]
    printf '%s  %s\n' "$PHP_RUNTIME_SHA256" "$archive" | sha256sum --check
    tar --keep-old-files -xzf "$archive"
    check_inputs
    ;;
  *) exit 64 ;;
esac
