#!/usr/bin/env bash
set -euo pipefail
p=$(lean --print-prefix)
tmp=$(mktemp -d /var/tmp/vo2645-rt.XXXXXXXX)
trap 'rm -rf -- "$tmp"' EXIT
mkdir -p "$tmp"/{lib,share/lean}
cp "$p"/LICENSE{,S} "$tmp/share/lean/"
cp "$p/lib/lean/libleanshared.so" "$tmp/lib/"
tar -C "$tmp" --sort=name --mtime=@0 --numeric-owner --owner=0 --group=0 \
  --mode=u+rwX,go+rX,go-w -cf - lib share | gzip -n -1 > "$1/runtime.tgz"
