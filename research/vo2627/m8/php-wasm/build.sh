#!/usr/bin/env bash
# Build the wasm32 package of one route and its two PHP-Wasm extensions.
#   bash build.sh ROUTE COMPILER_DIR OUTPUT_DIR
# COMPILER_DIR is what `bash ../native/compile.sh ROOT ROUTE` leaves in
# ROOT/compiler: the fixture's Lean C, its 64-bit transport and its headers.
# The environment names the inputs this build does not make:
#   EMSDK        PHP-Wasm's pinned Emscripten SDK, 3.1.68.
#   RUNTIME      the Lean runtime side module that the product's
#                buildPhpWasmCopiedRuntime built: include, lib, runtime.json.
#   PHP_HEADERS  configured PHP 8.4.1 wasm32 headers: Zend, main, TSRM, ext.
#   STD_OBJECTS  a directory of wasm32 objects for Std.Data.HashMap.Basic and
#                the Std modules it imports. The word stand-in links an empty
#                initializer in their place, for diagnosis only.
#   EM_CACHE     a private Emscripten cache.
# OUTPUT_DIR then holds sdk.tgz, runtime.tgz and release.json, which names
# every packed file and every input by its SHA-256. The runtime archive is
# the same for both routes. Two builds of a route give the same three files.
set -euo pipefail
route=$1 compiler=$(cd "$2" && pwd) out=$3
here=$(cd "$(dirname "$0")" && pwd)
: "${EMSDK:?}" "${RUNTIME:?}" "${PHP_HEADERS:?}" "${STD_OBJECTS:?}" "${EM_CACHE:?}"
export EM_CONFIG="$EMSDK/.emscripten" EMCC_CORES=2
emcc="$EMSDK/upstream/emscripten/emcc"
[[ $("$emcc" --version | head -1) == *' 3.1.68 (ceee49d2ecdab36a3feb85a684f8e5a453dde910)' ]]
[[ $(cat "$PHP_HEADERS/.lean-bridge-configured") == 0454901ed1518cfb42bc77ac91728591b58c3e6e:bd9a46bf4984bfbdfef4bb6f5b04b7dcd6264c89:ceee49d2ecdab36a3feb85a684f8e5a453dde910 ]]
runtime_library=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["library"])' "$RUNTIME/runtime.json")
mkdir "$out"
out=$(cd "$out" && pwd)
work="$out/work" package="$out/package"
mkdir -p "$work" "$package"/{lib,include,metadata}

# The 32-bit transport, the View sites and the new identities.
node "$here/lower32.mjs" "$route" "$compiler" "$work/gen" > "$out/lowering.json"
node "$here/generate.mjs" "$work/gen" "$work/gen/layout.json" "$work/gen" > /dev/null
cd "$work"
cp gen/{native.c,probe-graph.h,probe-graph-types.h,probe.h,views.h,stubs-copies.inc,stubs-views.inc,layout.inc} .
cp "$compiler"/{Portable,Corpus,Cases,Dictionaries,Live}.c "$compiler/sites.inc" .
cp "$here/../native/context.c" "$here/../native/bridge.c" "$here/vowasm.c" .

# The owner code, guarded as ../native/link.sh guards it. Its carrier sizes
# are pinned to x86-64. On wasm32 every pointer and size is half as wide.
python3 - "$here/../../m6/live/owners.c" <<'PY'
from pathlib import Path
import sys
s = Path(sys.argv[1]).read_text()
for old, new in [
    ("return r && pthread_equal", "return vo8_current() && r && pthread_equal"),
    ("  pthread_mutex_lock(&init_lock);", "  if (vo8_open(PROBE_ABI, PROBE_ID)) return VO_STALE;\n  pthread_mutex_lock(&init_lock);"),
    ("started=probe_open(PROBE_ABI,PROBE_ID) ? -1 : 1;", "started=1;"),
    ("sizeof(probe_checked_nat_t)==80 && sizeof(probe_tree_t)==56", "sizeof(probe_checked_nat_t)==40 && sizeof(probe_tree_t)==28"),
    ("sizeof(probe_nested_tree_t)==72 && sizeof(probe_tree_entries_t)==48", "sizeof(probe_nested_tree_t)==36 && sizeof(probe_tree_entries_t)==24"),
    ("sizeof(probe_graph_9e320bfe2751d12fe65a_t)==104", "sizeof(probe_graph_9e320bfe2751d12fe65a_t)==52"),
    ("sizeof(probe_graph_dd733bc1d12cd8b38110_t)==120", "sizeof(probe_graph_dd733bc1d12cd8b38110_t)==60"),
    ("sizeof(ng_allocation)==48 && sizeof(vo_view)==32", "sizeof(ng_allocation)==32 && sizeof(vo_view)==32"),
]:
    assert s.count(old) == 1, old
    s = s.replace(old, new)
Path("guarded-owners.c").write_text(s)
PY

flags=(-O1 -g0 -fPIC -DNDEBUG -ffp-contract=off "-ffile-prefix-map=$work=/build/vo-wasm" "-ffile-prefix-map=$RUNTIME=/build/runtime" -I"$RUNTIME/include")
for module in Portable Corpus Cases Dictionaries; do
  "$emcc" "${flags[@]}" -c "$module.c" -o "$module.o"
done
"$emcc" "${flags[@]}" -DLEAN_EXPORTING -c Live.c -o exported.o
"$emcc" "${flags[@]}" -std=c11 -c context.c -o context.o

# Std. The compiled fixture needs one symbol from it, the initializer of
# Std.Data.HashMap.Basic, and that initializer runs those of its imports.
if [[ $STD_OBJECTS == stand-in ]]; then
  cat > std-stand-in.c <<'C'
#include <lean/lean.h>
lean_object *initialize_Std_Data_HashMap_Basic(uint8_t builtin) { (void)builtin; return lean_io_result_mk_ok(lean_box(0)); }
C
  "$emcc" "${flags[@]}" -c std-stand-in.c -o std-stand-in.o
  std=(std-stand-in.o)
  echo '{"std":"stand-in"}' > "$out/std.json"
else
  std=("$STD_OBJECTS"/*.o)
  python3 - "$out/std.json" "${std[@]}" <<'PY'
import hashlib, json, sys
from pathlib import Path
Path(sys.argv[1]).write_text(json.dumps({"std": {Path(p).name: hashlib.sha256(Path(p).read_bytes()).hexdigest() for p in sys.argv[2:]}}, sort_keys=True) + "\n")
PY
fi

# One graph module holds the Lean code and the admission state, as
# libvo_graph.so does natively. It exports what ../native/link.sh exports.
"$EMSDK/upstream/bin/llvm-nm" --defined-only --extern-only exported.o Dictionaries.o Cases.o Corpus.o Portable.o context.o \
  | awk '$3 ~ /^(lean_bridge_|live_|vo8_)/ {print "_" $3}' | LC_ALL=C sort -u > graph-exports.txt
[[ $(wc -l < graph-exports.txt) -gt 40 ]]
link=(-O1 -g0 -fPIC -sSIDE_MODULE=2 -Wl,--no-entry)
"$emcc" "${link[@]}" -sEXPORTED_FUNCTIONS=@graph-exports.txt exported.o Dictionaries.o Cases.o Corpus.o Portable.o context.o "${std[@]}" \
  "$RUNTIME/$runtime_library" -o "$package/lib/libvo_graph.so"

# Each extension holds one bridge and its stubs. Only get_module leaves it.
php=(-I"$PHP_HEADERS" -I"$PHP_HEADERS/Zend" -I"$PHP_HEADERS/main" -I"$PHP_HEADERS/TSRM" -I"$PHP_HEADERS/ext" "-ffile-prefix-map=$PHP_HEADERS=/build/php")
for role in copies views; do
  if [[ $role == views ]]; then bridge=(-DVIEWS) extension=(-DEXT_VIEWS); else bridge=() extension=(); fi
  "$emcc" "${flags[@]}" -std=c11 -Wall -Wextra -Werror "${bridge[@]}" -c bridge.c -o "bridge-$role.o"
  "$emcc" "${flags[@]}" "${php[@]}" "${extension[@]}" -c vowasm.c -o "vowasm-$role.o"
  "$emcc" "${link[@]}" "-sEXPORTED_FUNCTIONS=['_get_module']" "vowasm-$role.o" "bridge-$role.o" \
    "$package/lib/libvo_graph.so" "$RUNTIME/$runtime_library" -o "$package/lib/php8.4-vo_$role.so"
done
cp probe.h probe-graph.h probe-graph-types.h views.h "$package/include/"
cp gen/layout.json "$compiler/request.json" "$compiler/component.json" "$package/metadata/"
cp "$compiler/c/package/metadata/"{api.binding-ir.v5,dictionary}.json "$package/metadata/"
mkdir -p "$out/runtime-package/lib"
cp "$RUNTIME/$runtime_library" "$out/runtime-package/lib/"
cp "$RUNTIME/runtime.json" "$out/runtime-package/"

pack() {
  tar -C "$1" --sort=name --mtime=@0 --numeric-owner --owner=0 --group=0 \
    --mode=u+rwX,go+rX,go-w -cf - "${@:3}" | gzip -n -9 > "$2"
}
pack "$package" "$out/sdk.tgz" include lib metadata
pack "$out/runtime-package" "$out/runtime.tgz" lib runtime.json
python3 - "$route" "$out" "$compiler" "$("$emcc" --version | head -1)" <<'PY'
import hashlib, json, sys
from pathlib import Path
route, out, compiler, emcc = sys.argv[1], Path(sys.argv[2]), Path(sys.argv[3]), sys.argv[4]
digest = lambda path: hashlib.sha256(Path(path).read_bytes()).hexdigest()
tree = lambda root: {str(p.relative_to(root)): digest(p) for p in sorted(root.rglob("*")) if p.is_file()}
lowering = json.loads((out / "lowering.json").read_text())
runtime = json.loads((out / "runtime-package/runtime.json").read_text())
release = {
    "route": route, "wordBits": 32, "target": "wasm32-unknown-emscripten",
    "identities": lowering["identities"], "lowering": lowering["files"],
    "compiler": emcc.split(" ld) ")[1],
    "php": "8.4.1 in php-wasm 0.1.0",
    "runtime": {"library": runtime["library"], "pins": runtime["pins"], "manifest": digest(out / "runtime-package/runtime.json")},
    "std": json.loads((out / "std.json").read_text())["std"],
    # The fixture's own sources, as the native build of this route left them.
    "fixture": {name: digest(compiler / name) for name in ["Portable.c", "Corpus.c", "Cases.c", "Dictionaries.c", "Live.c", "sites.inc", "native.c", "probe.h", "views.h", "request.json", "component.json"]},
    "files": tree(out / "package"),
    "runtimeFiles": tree(out / "runtime-package"),
    "archives": {name: digest(out / name) for name in ["sdk.tgz", "runtime.tgz"]},
}
(out / "release.json").write_text(json.dumps(release, indent=2, sort_keys=True) + "\n")
PY
rm -r "$work" "$package" "$out/runtime-package" "$out/lowering.json" "$out/std.json"
