#!/usr/bin/env bash
# Relink only the resident, single-agent browser profile. The general SDK
# and all historical release inputs stay byte-for-byte unchanged.
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/env.sh
source scripts/lean-runtime-config.sh
[[ "$LEAN_WASM_RUNTIME_PROFILE" == browser ]]
sdk="$LEAN_WASM_PROJECT_ROOT/build/lean-runtime/$LEAN_WASM_RUNTIME_BUILD_ID"
spike="$LEAN_WASM_LINK_SPIKE_DIR"
out="$LEAN_WASM_PROJECT_ROOT/build/gallery/runtime"
mkdir -p "$out"
[[ "$(<"$sdk/source/.lean-wasm-patched")" == "$LEAN_WASM_LEAN_COMMIT $LEAN_WASM_PATCH_SET_SHA browser" ]]
if [[ ! -f "$spike/lazy/main.o" ]]; then
  bash scripts/build-lean-link-spike.sh --link-only
fi
input=poc/lean-link-spike/component_scalar.cpp
[[ "$(sha256sum "$input" | cut -d' ' -f1)" == 178f3cce4891b519b7cc0d42569cba84a5e0f58820590ed49b70fda28f3ca719 ]]
patch --batch --fuzz=0 --output="$out/component_scalar.cpp" "$input" demos/gallery-symbols.patch
[[ "$(sha256sum "$out/component_scalar.cpp" | cut -d' ' -f1)" == 4d678eea29c80b6d6ccdc51b531d459ada1052d225d41ba57d79ff06862240a7 ]]
flags=(-O2 "-ffile-prefix-map=$sdk=/workspace/build/lean-runtime/current"
  "-fdebug-prefix-map=$sdk=/workspace/build/lean-runtime/current"
  "-fmacro-prefix-map=$sdk=/workspace/build/lean-runtime/current"
  "${LEAN_WASM_PROFILE_CC_FLAGS[@]}" -I"$spike/generated" -I"$sdk/cmake/include"
  -I"$sdk/source/src/include")
em++ "${flags[@]}" -I"$sdk/source/src" -Ipoc/lean-link-spike \
  -c "$out/component_scalar.cpp" -o "$out/component_scalar.o"
em++ "$spike/lazy/main.o" "$spike/lazy/runtime_lifecycle.o" \
  "$out/component_scalar.o" "$spike/lazy/owned-runtime.o" \
  -Wl,--start-group "$sdk/cmake/lib/lean/libInit.a" "$sdk/cmake/lib/lean/libleanrt.a" \
  "$sdk/cmake/libuv/src/libuv/libuv.a" -Wl,--end-group "${flags[@]}" \
  -sMAIN_MODULE=2 -sMODULARIZE=1 -sEXPORT_ES6=1 -sENVIRONMENT=web,worker,node \
  -sALLOW_MEMORY_GROWTH=1 -sEXPORTED_RUNTIME_METHODS=loadDynamicLibrary,HEAP8,FS \
  -sEXPORTED_FUNCTIONS=@"$spike/audit/main-exports.json" -Wl,--no-entry -o "$out/main.mjs"
# This runtime is an input to the component builds, including those run in Docker.
(cd "$out" && sha256sum main.mjs main.wasm > "$LEAN_WASM_RUNTIME_BUILD_ID.sha256")
