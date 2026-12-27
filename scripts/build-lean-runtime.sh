#!/usr/bin/env bash

set -euo pipefail

LEAN_WASM_PROJECT_ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
# shellcheck source=env.sh
source "$LEAN_WASM_PROJECT_ROOT/scripts/env.sh"
# shellcheck source=lean-runtime-config.sh
source "$LEAN_WASM_PROJECT_ROOT/scripts/lean-runtime-config.sh"

LEAN_SOURCE=${LEAN_WASM_LEAN_SOURCE:-$LEAN_WASM_PROJECT_ROOT/.toolchains/lean4-src}

if [[ -d "$LEAN_SOURCE/.git" ]]; then
  actual_lean_commit=$(git -C "$LEAN_SOURCE" rev-parse HEAD)
elif [[ -f "$LEAN_SOURCE/.lean-wasm-source-commit" ]]; then
  actual_lean_commit=$(<"$LEAN_SOURCE/.lean-wasm-source-commit")
else
  echo "Missing pinned Lean source identity; run npm run bootstrap or supply LEAN_WASM_LEAN_SOURCE." >&2
  exit 1
fi
if [[ "$actual_lean_commit" != "$LEAN_WASM_LEAN_COMMIT" ]]; then
  echo "Lean source commit mismatch: expected $LEAN_WASM_LEAN_COMMIT, got $actual_lean_commit" >&2
  exit 1
fi

# A runtime-only consumer can link a small, separately compiled Lean program
# without building the entire Init static facet. Keep the sparse source tree
# out of the full runtime cache, even when the compiler pins are identical.
facet=${LEAN_WASM_RUNTIME_FACET:-full}
case "$facet" in
  full) suffix= ;;
  # '+' cannot occur in a variant, so no full build aliases this cache.
  core) suffix=+core ;;
  *) echo "Unknown LEAN_WASM_RUNTIME_FACET: $facet (expected full or core)" >&2; exit 1 ;;
esac
BUILD_ROOT="${LEAN_WASM_RUNTIME_CACHE:-$LEAN_WASM_PROJECT_ROOT/build/lean-runtime}/$LEAN_WASM_RUNTIME_BUILD_ID$suffix"
PATCHED_SOURCE="$BUILD_ROOT/source"
CMAKE_BUILD="$BUILD_ROOT/cmake"
PREPARED_STAMP="$PATCHED_SOURCE/.lean-wasm-patched"

if [[ ! -f "$PREPARED_STAMP" ]]; then
  mkdir -p "$PATCHED_SOURCE"
  if [[ -d "$LEAN_SOURCE/.git" ]]; then
    paths=()
    if [[ "$facet" == core ]]; then paths=(src tests LICENSE); fi
    git -C "$LEAN_SOURCE" archive "$LEAN_WASM_LEAN_COMMIT" "${paths[@]}" | tar -x -C "$PATCHED_SOURCE"
  elif [[ "$facet" == core ]]; then
    cp -a "$LEAN_SOURCE/src" "$LEAN_SOURCE/tests" "$LEAN_SOURCE/LICENSE" "$PATCHED_SOURCE/"
    chmod -R u+w "$PATCHED_SOURCE"
  else
    cp -a "$LEAN_SOURCE/." "$PATCHED_SOURCE/"
    chmod -R u+w "$PATCHED_SOURCE"
    rm "$PATCHED_SOURCE/.lean-wasm-source-commit"
  fi
  for lean_patch in "${LEAN_WASM_LEAN_PATCHES[@]}"; do
    patch --batch --forward -d "$PATCHED_SOURCE" -p1 < "$lean_patch"
  done
  printf '%s\n' "$LEAN_WASM_LEAN_COMMIT $LEAN_WASM_PATCH_SET_SHA $LEAN_WASM_RUNTIME_PROFILE" > "$PREPARED_STAMP"
fi

expected_stamp="$LEAN_WASM_LEAN_COMMIT $LEAN_WASM_PATCH_SET_SHA $LEAN_WASM_RUNTIME_PROFILE"
actual_stamp=$(<"$PREPARED_STAMP")
if [[ "$actual_stamp" != "$expected_stamp" ]]; then
  echo "Patched source identity mismatch: expected '$expected_stamp', got '$actual_stamp'" >&2
  exit 1
fi

HOST_LEAN_PREFIX=${LEAN_WASM_HOST_LEAN_PREFIX:-$(lean --print-prefix)}

LIBUV_SOURCE_ARGS=()
if [[ "$facet" == core ]]; then LIBUV_SOURCE_ARGS+=("-DBUILD_TESTING=OFF"); fi
if [[ -n "${LEAN_WASM_LIBUV_SOURCE:-}" ]]; then
  LIBUV_SOURCE_ARGS+=("-DLEAN_WASM_LIBUV_SOURCE=$LEAN_WASM_LIBUV_SOURCE")
fi

emcmake cmake \
  -S "$PATCHED_SOURCE/src" \
  -B "$CMAKE_BUILD" \
  -G "Unix Makefiles" \
  -DSTAGE=1 \
  -DPREV_STAGE="$HOST_LEAN_PREFIX" \
  -DCMAKE_BUILD_TYPE=Release \
  -DUSE_GMP=OFF \
  -DUSE_MIMALLOC=OFF \
  -DMULTI_THREAD="$LEAN_WASM_MULTI_THREAD" \
  -DMMAP=OFF \
  -DCCACHE=OFF \
  -DUSE_GITHASH=OFF \
  "${LIBUV_SOURCE_ARGS[@]}" \
  "-DCMAKE_C_FLAGS=-ffile-prefix-map=$BUILD_ROOT=/workspace/build/lean-runtime/current -fdebug-prefix-map=$BUILD_ROOT=/workspace/build/lean-runtime/current -fmacro-prefix-map=$BUILD_ROOT=/workspace/build/lean-runtime/current -ffile-prefix-map=$LEAN_WASM_PROJECT_ROOT=/workspace -fdebug-prefix-map=$LEAN_WASM_PROJECT_ROOT=/workspace -fmacro-prefix-map=$LEAN_WASM_PROJECT_ROOT=/workspace" \
  "-DCMAKE_CXX_FLAGS=-ffile-prefix-map=$BUILD_ROOT=/workspace/build/lean-runtime/current -fdebug-prefix-map=$BUILD_ROOT=/workspace/build/lean-runtime/current -fmacro-prefix-map=$BUILD_ROOT=/workspace/build/lean-runtime/current -ffile-prefix-map=$LEAN_WASM_PROJECT_ROOT=/workspace -fdebug-prefix-map=$LEAN_WASM_PROJECT_ROOT=/workspace -fmacro-prefix-map=$LEAN_WASM_PROJECT_ROOT=/workspace" \
  "-DLEANC_INTERNAL_FLAGS=-ffile-prefix-map=$BUILD_ROOT=/workspace/build/lean-runtime/current -fdebug-prefix-map=$BUILD_ROOT=/workspace/build/lean-runtime/current -fmacro-prefix-map=$BUILD_ROOT=/workspace/build/lean-runtime/current ${LEAN_WASM_PROFILE_CC_FLAGS[*]}" \
  -DINSTALL_CADICAL=OFF \
  -DINSTALL_LEANTAR=OFF \
  -DWFAIL=OFF

cmake --build "$CMAKE_BUILD" --target leanrt --parallel "${CMAKE_BUILD_PARALLEL_LEVEL:-$(nproc)}"

LEAN_RUNTIME_ARCHIVE="$CMAKE_BUILD/lib/lean/libleanrt.a"
if [[ ! -f "$LEAN_RUNTIME_ARCHIVE" ]]; then
  echo "Lean runtime archive was not produced: $LEAN_RUNTIME_ARCHIVE" >&2
  exit 1
fi

if [[ -d "$CMAKE_BUILD/libuv/src/libuv/.git" ]]; then
  actual_libuv_commit=$(git -C "$CMAKE_BUILD/libuv/src/libuv" rev-parse HEAD)
elif [[ -f "$CMAKE_BUILD/libuv/src/libuv/.lean-wasm-source-commit" ]]; then
  actual_libuv_commit=$(<"$CMAKE_BUILD/libuv/src/libuv/.lean-wasm-source-commit")
else
  echo "Missing libuv source identity." >&2
  exit 1
fi
if [[ "$actual_libuv_commit" != "$LEAN_WASM_LIBUV_COMMIT" ]]; then
  echo "libuv commit mismatch: expected $LEAN_WASM_LIBUV_COMMIT, got $actual_libuv_commit" >&2
  exit 1
fi

if [[ "$facet" == core ]]; then
  echo "lean_runtime_archive=$LEAN_RUNTIME_ARCHIVE"
  echo "lean_runtime_profile=$LEAN_WASM_RUNTIME_PROFILE"
  echo "libuv_commit=$actual_libuv_commit"
  exit 0
fi

# Only the source checkout ships the CI retry helper. Keep installed, local
# and sandboxed Nix builds independent of it. Retry just Init, not the C++
# runtime build, archive checks, or downstream consumers.
init_build=(make)
retry_helper="$LEAN_WASM_PROJECT_ROOT/scripts/retry-lean-bootstrap-ci.sh"
if [[ "${GITHUB_ACTIONS:-}" == true && -f "$retry_helper" ]]; then
  init_build=(bash "$retry_helper" make)
fi

# The generated stdlib makefile exports LEAN_CC=emcc; invoking Lake directly
# would silently produce host objects.
# Lake does not inherit CMake's archiver from LEANMAKE_OPTS. Use the target
# SDK to index its own LTO bitcode instead of Lean's bundled host llvm-ar.
"${init_build[@]}" \
  -C "$PATCHED_SOURCE/src" \
  -f "$CMAKE_BUILD/stdlib.make" \
  Init \
  LEAN_AR="$LEAN_WASM_EMSDK/upstream/bin/llvm-ar" \
  LEAN_BASH="$(command -v bash)" \
  LAKE_EXTRA_ARGS=Init:static

LEAN_INIT_ARCHIVE="$CMAKE_BUILD/lib/lean/libInit.a"
if [[ ! -f "$LEAN_INIT_ARCHIVE" ]]; then
  echo "Lean Init archive was not produced: $LEAN_INIT_ARCHIVE" >&2
  exit 1
fi

AUDIT_DIR="$BUILD_ROOT/audit"
mkdir -p "$AUDIT_DIR"
"$LEAN_WASM_EMSDK/upstream/bin/llvm-ar" t "$LEAN_RUNTIME_ARCHIVE" > "$AUDIT_DIR/libleanrt-members.txt"
"$LEAN_WASM_EMSDK/upstream/bin/llvm-nm" --defined-only "$LEAN_RUNTIME_ARCHIVE" > "$AUDIT_DIR/libleanrt-defined-symbols.txt"
"$LEAN_WASM_EMSDK/upstream/bin/llvm-ar" t "$LEAN_INIT_ARCHIVE" > "$AUDIT_DIR/libInit-members.txt"
"$LEAN_WASM_EMSDK/upstream/bin/llvm-nm" --defined-only "$LEAN_INIT_ARCHIVE" > "$AUDIT_DIR/libInit-defined-symbols.txt"
first_init_member=$(head -n 1 "$AUDIT_DIR/libInit-members.txt")
"$LEAN_WASM_EMSDK/upstream/bin/llvm-ar" p "$LEAN_INIT_ARCHIVE" "$first_init_member" > "$AUDIT_DIR/libInit-first-member.o"
# Init uses LTO, so archive members are LLVM bitcode. Force one representative
# member through the pinned target linker and inspect the resulting object.
emcc \
  -r \
  "${LEAN_WASM_PROFILE_CC_FLAGS[@]}" \
  "$AUDIT_DIR/libInit-first-member.o" \
  -o "$AUDIT_DIR/libInit-first-member-linked.o"
if ! file "$AUDIT_DIR/libInit-first-member-linked.o" | grep -q 'WebAssembly'; then
  echo "Lean Init archive cannot produce wasm32 objects" >&2
  exit 1
fi
sha256sum "${LEAN_WASM_LEAN_PATCHES[@]}" "$LEAN_RUNTIME_ARCHIVE" "$LEAN_INIT_ARCHIVE" > "$AUDIT_DIR/sha256.txt"

printf 'lean_runtime_archive=%s\n' "$LEAN_RUNTIME_ARCHIVE"
printf 'lean_init_archive=%s\n' "$LEAN_INIT_ARCHIVE"
printf 'lean_source_commit=%s\n' "$LEAN_WASM_LEAN_COMMIT"
printf 'lean_patch_set_sha256=%s\n' "$LEAN_WASM_PATCH_SET_SHA"
printf 'lean_runtime_profile=%s\n' "$LEAN_WASM_RUNTIME_PROFILE"
printf 'lean_multi_thread=%s\n' "$LEAN_WASM_MULTI_THREAD"
printf 'libuv_commit=%s\n' "$actual_libuv_commit"
