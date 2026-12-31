#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
sdk=${LEAN_WASM_EMSDK:-"$PWD/../../.toolchains/emsdk"}
sdk=$(cd "$sdk" && pwd -P)
export EM_CONFIG="${EM_CONFIG:-$sdk/.emscripten}"
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
node check.mjs "$sdk/upstream/emscripten/src/lib/libdylink.js"
node --input-type=module -e 'import {stageLookup} from "../../src/build/emscripten-lookup.mjs"; await stageLookup(process.argv[1], process.argv[2])' "$sdk/upstream/emscripten" "$work/compiler"
export EM_CACHE="$work/compiler/cache"
export EMCC_CORES="${EMCC_CORES:-4}"
export PATH="$work/compiler:$PATH"
for mode in single threaded; do
  flags=(-O2 -UNDEBUG)
  main=(-sMAIN_MODULE=2 -sEXIT_RUNTIME=1 -sENVIRONMENT=node)
  if [[ "$mode" == threaded ]]; then
    flags+=(-pthread)
    main+=(-sPTHREAD_POOL_SIZE=1)
  fi
  emcc "${flags[@]}" -sSIDE_MODULE=1 -DOFFSET=1 side.c -o "$work/first.wasm"
  emcc "${flags[@]}" -sSIDE_MODULE=1 -DOFFSET=2 side.c -o "$work/second.wasm"
  for compiler in "$sdk/upstream/emscripten" "$work/compiler"; do
    "$compiler/emcc" "${flags[@]}" "${main[@]}" probe.c --embed-file "$work/first.wasm@first.wasm" --embed-file "$work/second.wasm@second.wasm" -o "$work/main.cjs"
    echo "$mode $compiler"
    if [[ "$compiler" == "$work/compiler" ]]; then
      grep -Fq 'propertyIsEnumerable.call(lib.exports,' "$work/main.cjs"
      timeout 60 node "$work/main.cjs" | tee "$work/patched"
      cmp "$work/stock" "$work/patched"
    else
      grep -Fq 'Object.keys(lib.exports).indexOf(symbol)' "$work/main.cjs"
      timeout 60 node "$work/main.cjs" | tee "$work/stock"
    fi
  done
done
