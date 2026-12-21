#!/usr/bin/env bash
# Only callback acceptance shares this run's build. Release reproducibility
# jobs still compile the runtime independently in their clean environments.
set -euo pipefail
export LEAN_WASM_PROJECT_ROOT="$PWD"
# shellcheck source=scripts/lean-runtime-config.sh
source scripts/lean-runtime-config.sh
target="build/lean-runtime/$LEAN_WASM_RUNTIME_BUILD_ID"
archive="$RUNNER_TEMP/callback-runtime/runtime.tar.gz"
log=build/callback-runtime.log

case "$1" in
  pack)
    test -s build/lean-link-spike/lazy/main.wasm
    mkdir -p "$(dirname "$archive")"
    # The installed CLI needs the target headers, license, and patch stamp.
    # The C/npm probes also re-link a new host against the three archives.
    # Do not ship the CMake object tree or the compiler toolchains.
    tar -czf "$archive" "$log" build/lean-link-spike \
      "$target/cmake/include" "$target/source/LICENSE" "$target/source/.lean-wasm-patched" \
      "$target/cmake/lib/lean/libInit.a" "$target/cmake/lib/lean/libleanrt.a" \
      "$target/cmake/libuv/src/libuv/libuv.a" --exclude='*.lean' "$target/source/src"
    digest=$(sha256sum "$archive")
    echo "sha256=${digest%% *}" >> "$GITHUB_OUTPUT"
    ;;
  restore)
    [[ "$CALLBACK_RUNTIME_SHA256" =~ ^[0-9a-f]{64}$ ]]
    printf '%s  %s\n' "$CALLBACK_RUNTIME_SHA256" "$archive" | sha256sum --check
    tar --keep-old-files -xzf "$archive"
    test -s build/lean-link-spike/lazy/main.wasm
    test -s "$target/cmake/include/lean/version.h"
    test -s "$target/source/src/runtime/object.h"
    test -s "$target/cmake/lib/lean/libInit.a"
    test -s "$target/cmake/lib/lean/libleanrt.a"
    test -s "$target/cmake/libuv/src/libuv/libuv.a"
    test -s "$target/source/LICENSE"
    test "$(<"$target/source/.lean-wasm-patched")" = "$LEAN_WASM_LEAN_COMMIT $LEAN_WASM_PATCH_SET_SHA browser"
    mv "$log" "build/${GITHUB_JOB%results}result-runtime.log"
    ;;
  *) exit 64 ;;
esac
