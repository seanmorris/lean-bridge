#!/usr/bin/env bash
# Compile in a new directory. No PHP-Wasm archives or x86-64 objects participate.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
route=$1
work=$2
out=$3
export LEAN_NUM_THREADS=2 LC_ALL=C.UTF-8
node "$here/../../m2/compile.mjs" "$work"
node "$here/../../m2/verify.mjs" "$work"
cd "$work"
cp "$here/../../m5/"{Dictionaries,Inspect}.lean "$here/../../../../integrations/dictionaries/Verify.lean" .
cp "$here/frame.c" .
export LEAN_PATH=$PWD LEAN_SRC_PATH=$PWD
lean -o Verify.olean Verify.lean
for m in Portable Corpus Cases Dictionaries; do
    lean -o "$m.olean" -c "$m.c" "$m.lean"
done
lean Inspect.lean > facts.json
node "$here/lower.mjs" "$route" "$work/facts.json" "$work"
lean -c Live.c Live.lean
unset LEAN_PATH LEAN_SRC_PATH
python3 "$here/stdlib.py" "$TARGET" "$EMSDK"
emcc -O1 -fwasm-exceptions -DLEAN_EMSCRIPTEN -ffp-contract=off -DNDEBUG -I"$TARGET/cmake/include" \
    -c Portable.c Corpus.c Cases.c Dictionaries.c Live.c Std.*.c
bash "$here/link.sh"
node "$here/package.mjs" "$work" "$out"
