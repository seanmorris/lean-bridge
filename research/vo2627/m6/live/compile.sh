#!/usr/bin/env bash
set -euo pipefail
unset M4
export LEAN_PATH=$PWD LEAN_SRC_PATH=$PWD
p=$(lean --print-prefix)
lean -o Live.olean -c Live.c Live.lean
leanc -c -O1 -fPIC Live.c -o Live.o
cc -std=c11 -O1 -fPIC -ffunction-sections -fdata-sections -I"$p/include" -c owner-bridge.c -o owner-bridge.o
mapfile -t roots < <(sed -n 's/^[a-z_0-9]* \(vo_[a-z_]*\)(.*/-u\1/p' views.h)
[[ ${#roots[@]} -ge 25 ]]
ld -r --gc-sections -u probe_live "${roots[@]}" \
  Live.o Dictionaries.o Cases.o Corpus.o Portable.o owner-bridge.o -L"$p/lib/lean" -L"$p/lib" \
  -Bstatic --start-group -lStd -lInit -lleanrt -lcadical -lc++ -lc++abi -lunwind -lgmp -luv -lssl -lcrypto --end-group -o views.o
strip --strip-debug views.o
if [[ -e runner.c ]]; then
  cc -std=c11 -O1 -Wall -Wextra -Werror -Wl,--gc-sections runner.c views.o -lm -ldl -lrt -lpthread -o session
  strip session
fi
