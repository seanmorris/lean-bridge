#!/usr/bin/env bash
# The two C entry point libraries share the verified Lean values and runtime.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
cd "$1"
dest=$2
p=$(lean --print-prefix)
mkdir -p "$dest"/{include,lib,metadata}
cp probe.h probe-graph-types.h probe-graph.h views.h "$dest/include/"
cp c/package/metadata/{api.binding-ir.v5,dictionary,layout}.json "$dest/metadata/"
cp c/package/metadata/sizes.txt request.json component.json "$dest/metadata/"
cp "$here"/{context.c,bridge.c} .
# Reject foreign callers before they can change admission or take a lock.
python3 - "$here/../../m6/live/owners.c" <<'PY'
from pathlib import Path
import sys
s=Path(sys.argv[1]).read_text()
for old,new in [
 ("return r && pthread_equal", "return vo8_current() && r && pthread_equal"),
 ("  pthread_mutex_lock(&init_lock);", "  if (vo8_open(PROBE_ABI, PROBE_ID)) return VO_STALE;\n  pthread_mutex_lock(&init_lock);"),
 ("started=probe_open(PROBE_ABI,PROBE_ID) ? -1 : 1;", "started=1;")]:
 assert s.count(old)==1
 s=s.replace(old,new)
Path("guarded-owners.c").write_text(s)
PY
ccflags=(-fPIC -O1 -std=c11 -I"$p/include" -ffunction-sections -fdata-sections)
shared=(-shared -Wl,-z,defs,-z,now,-z,relro,--gc-sections,-rpath,'$ORIGIN' -pthread)
cc "${ccflags[@]}" -c context.c
leanc -c -DLEAN_EXPORTING -O1 -fPIC Live.c -o exported.o
echo "{ global: lean_bridge_*; live_*; vo8_*; local: *; };" > core.map
cc "${shared[@]}" -Wl,-soname,libvo_graph.so,--version-script=core.map -o "$dest/lib/libvo_graph.so" \
  exported.o Dictionaries.o Cases.o Corpus.o Portable.o context.o -L"$p/lib/lean" -lleanshared
for role in copies views; do
  if [[ "$role" == copies ]]; then
    echo '{ global: probe_*; copy_runtime_identity; local: *; };' > exports.map
    flag=()
  else
    echo '{ global: vo_*; view_runtime_identity; local: *; };' > exports.map
    flag=(-DVIEWS)
  fi
  lib="libvo_$role.so"
  cc "${ccflags[@]}" "${flag[@]}" "${shared[@]}" -Wl,--version-script=exports.map,-soname,"$lib" \
    -o "$dest/lib/$lib" bridge.c -L"$dest/lib" -lvo_graph -L"$p/lib/lean" -lleanshared
done
