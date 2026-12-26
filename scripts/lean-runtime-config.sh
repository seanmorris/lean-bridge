#!/usr/bin/env bash

# Shared, content-addressed inputs for Lean runtime profile builds. The caller
# defines LEAN_WASM_PROJECT_ROOT and sources scripts/env.sh first.
LEAN_WASM_LEAN_COMMIT=6be762c4573d467cf3159beda61a8e74cc269a36
LEAN_WASM_LIBUV_COMMIT=840404ce8ba7cc0204be52389a6cfff9f2c90fb6
LEAN_WASM_LEAN_PATCHES=(
  "$LEAN_WASM_PROJECT_ROOT/patches/lean4-4.37.1-emscripten-conditional-pthreads.patch"
  "$LEAN_WASM_PROJECT_ROOT/patches/lean4-4.37.1-offline-libuv-source.patch"
  "$LEAN_WASM_PROJECT_ROOT/patches/lean4-4.37.1-wasm-rename-if-new.patch"
)
LEAN_WASM_RUNTIME_PROFILE=${LEAN_WASM_RUNTIME_PROFILE:-browser}

LEAN_WASM_PATCH_SET_SHA=$(
  sha256sum "${LEAN_WASM_LEAN_PATCHES[@]}" \
    | awk '{print $1}' \
    | sha256sum \
    | awk '{print $1}'
)
LEAN_WASM_RUNTIME_VARIANT=${LEAN_WASM_RUNTIME_VARIANT:-}
if [[ -n "$LEAN_WASM_RUNTIME_VARIANT" && ! "$LEAN_WASM_RUNTIME_VARIANT" =~ ^[a-z0-9][a-z0-9.-]*$ ]]; then
  echo "Invalid Lean Wasm runtime variant: $LEAN_WASM_RUNTIME_VARIANT" >&2
  exit 1
fi
LEAN_WASM_ARTIFACT_TARGET=${LEAN_WASM_ARTIFACT_TARGET:-$LEAN_WASM_RUNTIME_PROFILE}
if [[ ! "$LEAN_WASM_ARTIFACT_TARGET" =~ ^[a-z0-9][a-z0-9.-]*$ ]]; then
  echo "Invalid Lean Wasm artifact target: $LEAN_WASM_ARTIFACT_TARGET" >&2
  exit 1
fi
LEAN_WASM_RUNTIME_VARIANT_SUFFIX=${LEAN_WASM_RUNTIME_VARIANT:+-$LEAN_WASM_RUNTIME_VARIANT}
LEAN_WASM_PROFILE_CC_FLAGS=(
  -fwasm-exceptions
  -flto
  -fPIC
  -ffp-contract=off
  -DLEAN_EMSCRIPTEN
  "-ffile-prefix-map=$LEAN_WASM_PROJECT_ROOT=/workspace"
  "-fdebug-prefix-map=$LEAN_WASM_PROJECT_ROOT=/workspace"
  "-fmacro-prefix-map=$LEAN_WASM_PROJECT_ROOT=/workspace"
)

case "$LEAN_WASM_RUNTIME_PROFILE" in
  browser)
    LEAN_WASM_MULTI_THREAD=OFF
    LEAN_WASM_LINK_SPIKE_DIR="$LEAN_WASM_PROJECT_ROOT/build/lean-link-spike$LEAN_WASM_RUNTIME_VARIANT_SUFFIX"
    ;;
  threaded)
    LEAN_WASM_MULTI_THREAD=ON
    LEAN_WASM_PROFILE_CC_FLAGS+=(-pthread)
    LEAN_WASM_LINK_SPIKE_DIR="$LEAN_WASM_PROJECT_ROOT/build/lean-link-spike-threaded"
    ;;
  threaded-task)
    LEAN_WASM_MULTI_THREAD=ON
    LEAN_WASM_PROFILE_CC_FLAGS+=(-pthread)
    LEAN_WASM_LINK_SPIKE_DIR="$LEAN_WASM_PROJECT_ROOT/build/lean-link-spike-threaded-task"
    ;;
  *)
    echo "Unsupported Lean Wasm runtime profile: $LEAN_WASM_RUNTIME_PROFILE" >&2
    exit 1
    ;;
esac

LEAN_WASM_RUNTIME_BUILD_ID="$LEAN_WASM_LEAN_COMMIT-$LEAN_WASM_PATCH_SET_SHA-$LEAN_WASM_RUNTIME_PROFILE$LEAN_WASM_RUNTIME_VARIANT_SUFFIX"
