#!/usr/bin/env bash
set -euo pipefail
# Run inside the generated directory. Keep object order and file paths stable.
flags=(-O1 -fwasm-exceptions -DLEAN_EMSCRIPTEN -ffp-contract=off -DNDEBUG -I"$TARGET/cmake/include")
emcc "${flags[@]}" -c bridge.c frame.c
em++ -O1 -fwasm-exceptions -ffp-contract=off Portable.o Corpus.o Cases.o Dictionaries.o Live.o Std.*.o bridge.o frame.o \
  -Wl,--start-group "$TARGET/cmake/lib/lean/libInit.a" "$TARGET/cmake/lib/lean/libleanrt.a" "$TARGET/cmake/libuv/src/libuv/libuv.a" -Wl,--end-group \
  -Wl,--no-entry -sMODULARIZE=1 -sEXPORT_ES6=1 -sENVIRONMENT=web,worker -sALLOW_MEMORY_GROWTH=1 \
  -sSTACK_SIZE=4194304 -sINITIAL_MEMORY=33554432 -sEXPORTED_RUNTIME_METHODS=HEAPU8 \
  -sEXPORTED_FUNCTIONS=_malloc,_free,_run_frame,_answer,_length -o module.mjs
wasm-tools validate --features all module.wasm
sha256sum module.mjs module.wasm
