#!/usr/bin/env bash
# Source roots, generated adapters, and outputs live only in scratch.
set -euo pipefail
unset M4
export LEAN_PATH=$PWD LEAN_SRC_PATH=$PWD
p=$(lean --print-prefix)
for mod in Portable Corpus Cases Dictionaries Bindings; do
  lean -o "$mod.olean" -c "$mod.c" "$mod.lean"
  leanc -c -O1 -fPIC "$mod.c" -o "$mod.o"
done
cc -std=c11 -O1 -fPIC -I"$p/include" -c bridge.c -o bridge.o
mapfile -t roots < <(sed -n 's/^uint32_t \([^(]*\)(.*/-u\1/p' probe-graph.h)
[[ ${#roots[@]} == 31 ]]
ld -r --gc-sections -u probe_open -u probe_live -u probe_fail_after "${roots[@]}" \
  Bindings.o Dictionaries.o Cases.o Corpus.o Portable.o bridge.o -L"$p/lib/lean" -L"$p/lib" \
  -Bstatic --start-group -lStd -lInit -lleanrt -lcadical -lc++ -lc++abi -lunwind -lgmp -luv -lssl -lcrypto --end-group -o probe.o
cc -std=c11 -Wall -Wextra -Werror -O1 -Wl,--gc-sections pipe.c probe.o -lm -ldl -lrt -lpthread -o runner
strip --strip-debug probe.o
strip runner
! readelf -d runner | grep -Ei '(RPATH|RUNPATH|liblean|libstdc[+])'
