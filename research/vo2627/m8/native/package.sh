#!/usr/bin/env bash
# Assemble two independent packages. The runtime is common to both routes.
set -euo pipefail
cd "$(dirname "$0")"
root=$1
route=$2
output=$3
work="$root/compiler"
dst="$root/package"
mkdir "$dst" "$output"
bash link.sh "$work" "$dst"
node generate.mjs "$work" "$route" "$dst"
python3 bind.py "$work" "$dst"
cp crate.lock "$dst/rust/Cargo.lock"
(cd "$dst/rust"; cargo vendor --offline --locked "$dst/vendor" > /dev/null)
tar -C "$root" --sort=name --mtime=@0 --numeric-owner --owner=0 --group=0 \
  --mode=u+rwX,go+rX,go-w -czf "$output/sdk.tgz" package
python3 control.py record "$route" "$output" "$dst"
