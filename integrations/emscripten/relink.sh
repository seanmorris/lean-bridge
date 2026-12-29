#!/usr/bin/env bash
# Compare a private, relinked loader with an installed, unchanged YAML consumer.
set -euo pipefail
consumer=$(realpath "${1:?expected a directory with installed runtime, yaml and yaml-views packages}")
results=$(realpath -m "${2:?expected a new results directory}")
cd "$(dirname "$0")/../.."
source scripts/env.sh
source scripts/lean-runtime-config.sh
[[ $LEAN_WASM_RUNTIME_PROFILE == browser && -z $LEAN_WASM_RUNTIME_VARIANT ]]
lazy=${LEAN_BRIDGE_RUNTIME_ROOT:-"$LEAN_WASM_LINK_SPIKE_DIR/lazy"}
runtime=${LEAN_BRIDGE_JS_TARGET_RUNTIME:-"$PWD/build/lean-runtime/$LEAN_WASM_RUNTIME_BUILD_ID"}
[[ $(<"$runtime/source/.lean-wasm-patched") == "$LEAN_WASM_LEAN_COMMIT $LEAN_WASM_PATCH_SET_SHA browser" ]]
sdk=$(realpath "$LEAN_WASM_EMSDK")
export EM_CONFIG="${EM_CONFIG:-$sdk/.emscripten}"
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
mkdir "$results"
node --input-type=module -e 'import {stageLookup} from "./integrations/emscripten/lookup.mjs"; await stageLookup(process.argv[1], process.argv[2])' "$sdk/upstream/emscripten" "$work/compiler"
export EM_CACHE="$work/compiler/cache"
export EMCC_CORES="${EMCC_CORES:-4}"
"$work/compiler/em++" "$lazy"/{main,runtime_lifecycle,component_scalar,owned-runtime}.o \
  -Wl,--start-group "$runtime"/cmake/lib/lean/{libInit,libleanrt}.a "$runtime/cmake/libuv/src/libuv/libuv.a" -Wl,--end-group \
  -O2 "${LEAN_WASM_PROFILE_CC_FLAGS[@]}" -sMAIN_MODULE=2 -sMODULARIZE=1 -sEXPORT_ES6=1 \
  -sENVIRONMENT=web,worker,node -sALLOW_MEMORY_GROWTH=1 -sEXPORTED_RUNTIME_METHODS=loadDynamicLibrary,HEAP8,FS \
  -sEXPORTED_FUNCTIONS=@"$lazy/../audit/main-exports.json" -Wl,--no-entry -o "$work/main.mjs"
cmp "$work/main.wasm" "$lazy/main.wasm"
grep -Fq 'propertyIsEnumerable.call(lib.exports,' "$work/main.mjs"
for variant in stock rebuilt; do
  dir="$work/$variant"
  mkdir -p "$dir/node_modules/@lean-bridge"
  cp -RL "$consumer/node_modules/@lean-bridge/"{runtime,yaml,yaml-views} "$dir/node_modules/@lean-bridge/"
  cp demos/lean-yaml/views/{api,benchmark,installed}.mjs "$dir/"
  internal="$dir/node_modules/@lean-bridge/runtime/internal"
  cmp "$internal/main.mjs" "$lazy/main.mjs"
  cmp "$internal/main.wasm" "$lazy/main.wasm"
  if [[ $variant == rebuilt ]]; then
    cp "$work/main.mjs" "$internal/main.mjs"
  fi
  (cd "$internal"; sha256sum main.mjs main.wasm) >"$results/$variant.sha256"
  node "$dir/installed.mjs"
done
for run in stock-1 rebuilt-1 rebuilt-2 stock-2; do
  node --expose-gc "$work/${run%-*}/benchmark.mjs" >"$results/$run.json"
  jq '.medianMs' "$results/$run.json"
done
