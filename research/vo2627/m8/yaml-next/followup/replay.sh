#!/usr/bin/env bash
# $1 is the unmodified, built native stage. Only change a new disposable copy.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
original=$(realpath "$1")
upstream=$(realpath "$2")
out=$(realpath "$3")
revision=94150639e46ae891ca609d8e195138548af0dc36
(cd "$original";lake env lean --run "$here/Chomp.lean" "$here/inputs.json") > "$out/upstream.jsonl"
cmp "$here/upstream.jsonl" "$out/upstream.jsonl"
cp -a "$original" "$out/port"
cd "$out/port"
for path in L4YAML/Proofs/Output/DumpRoundTrip.lean Tests/{DumpRoundTrip,Guards/Dump,VerifiedResult}.lean; do
    mkdir -p "$(dirname "$path")"
    git -C "$upstream" show "$revision:$path" > "$path"
done
git apply --check "$here/writer.patch"
git apply "$here/writer.patch"
printf '\n[[lean_lib]]\nname = "Tests"\n' >> lakefile.toml
lake build YamlViews Pilot Tests.DumpRoundTrip Tests.Guards.Dump
lake env lean --run "$here/../Repro.lean"
lake env lean --run "$here/DumpSuite.lean" > "$out/report.txt"
lake env lean --run "$here/Chomp.lean" "$here/inputs.json" > "$out/observed.jsonl"
node "$here/../native.mjs" "$out/port" "$out/fixed"
for f in direct scanners keys indexed; do cmp "$here/fixed/$f.json" "$out/fixed/$f.json"; done
cmp "$here/fixed/observed.jsonl" "$out/observed.jsonl"
cmp "$here/fixed/report.txt" "$out/report.txt"
node "$here/second.mjs" "$original" "$out" > "$out/second.json"
cmp "$here/second.json" "$out/second.json"
node "$here/check.mjs"
