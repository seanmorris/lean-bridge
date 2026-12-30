#!/usr/bin/env bash
# Materialize two independent Wasmtime overlays for the verified native SDK.
set -euo pipefail
cd "$(dirname "$0")"
dir=$1
inputs=$2
wt=${WASMTIME_HOME:-/app/.toolchains/wasmtime42}
export PATH="${WASM_TOOLS_BIN:-/app/.toolchains/wasm-tools/bin}:$PATH"
test "$(wasm-tools --version)" = 'wasm-tools 1.245.1 (76927bf4b 2026-02-12)'
grep -qx '#define WASMTIME_VERSION "42.0.1"' "$wt/include/wasmtime.h"
mkdir "$dir"
pack() {
  tar -C "$1" --sort=name --mode=u+rwX,go+rX,go-w --mtime=@0 --numeric-owner --owner=0 --group=0 -cf - "$2" | gzip -n -1 > "$3"
}
for pass in 1 2; do
  prod="$dir/engine-$pass"
  mkdir -p "$prod/engine/lib"
  cp -r "$wt/include" "$wt/LICENSE" "$prod/engine"
  cp "$wt/lib/libwasmtime.so" "$prod/engine/lib/"
  pack "$prod" engine "$dir/engine$pass.tgz"
  rm -rf -- "$prod"
  for route in ordinary reviewed; do
    run="$route$pass"
    build="$dir/build-$run"
    sdk="$build/package"
    target="$dir/$run"
    cmp "../native/evidence/$route/release.json" "$inputs/${route}1/release.json"
    python3 ../native/control.py install "$route" "$inputs/${route}1" "$build"
    mkdir -p "$build/wit"/{include,lib,component} "$target"
    node generate.mjs "$route" "$sdk" "$build"
    cc -std=c11 -Wall -Wextra -Werror -O1 -fPIC -shared -pthread -I. -I"$wt/include" -I"$sdk/include" \
      -Wl,-z,defs,-z,now,-z,relro,-soname,libprobe_wit.so,-rpath,'$ORIGIN/../../package/lib:$ORIGIN/../../engine/lib' \
      -o "$build/wit/lib/libprobe_wit.so" "$build/host.c" -L"$sdk/lib" -L"$wt/lib" \
      -lvo_copies -lvo_views -lvo_graph -lwasmtime
    cp "$build"/{route.json,model.json,probe.wasm,probe.wat,probe.wit,decoded.wit} "$build/wit/component/"
    cp "$build"/{probe_wasmtime.h,redirect.h} "$build/wit/include/"
    pack "$build" wit "$target/wit.tgz"
    rm -rf -- "$build"
    test ! -e "$build"
  done
done
cmp "$dir/engine1.tgz" "$dir/engine2.tgz"
mv "$dir/engine1.tgz" "$dir/engine.tgz"
rm "$dir/engine2.tgz"
for route in ordinary reviewed; do cmp "$dir/${route}1/wit.tgz" "$dir/${route}2/wit.tgz"; done
echo 'Reproduced both routes and the engine package'
