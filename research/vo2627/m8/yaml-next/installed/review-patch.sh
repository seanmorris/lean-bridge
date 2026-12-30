#!/usr/bin/env bash
# Write only to the disposable native comparison and its output directory.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
upstream=$(realpath "$1")
out=$(realpath "$2")
cd "$out/check/port"
revision=94150639e46ae891ca609d8e195138548af0dc36
files=(L4YAML/Output/Dump.lean L4YAML/Proofs/Output/DumpRoundTrip.lean Tests/DumpRoundTrip.lean Tests/Guards/Dump.lean)
python3 - "$here/streams.guard" <<'PY'
from pathlib import Path
import sys
guard=Path(sys.argv[1]).read_text()
path=Path("Tests/Guards/Dump.lean")
s=path.read_text()
marker="#guard dumpDocuments #[docMap, docSeq]"
assert s.count(marker)==1 and guard not in s
path.write_text(s.replace(marker,guard+marker))
PY
lake build Tests.Guards.Dump Tests.DumpRoundTrip
git -C "$upstream" show "$revision:Tests/Guards/Proofs/DumpRoundTrip.lean" > "$out/DumpRoundTrip.lean"
lake env lean "$out/DumpRoundTrip.lean"
lake env lean --run "$here/../followup/DumpSuite.lean" > "$out/review-suite.txt"
cmp "$out/review-suite.txt" "$here/../followup/fixed/report.txt"
lake env lean "$here/Axioms.lean" > "$out/axioms.txt"
# A private index lets Git emit a regular patch against the exact upstream commit.
export GIT_INDEX_FILE="$out/review.index"
export GIT_DIR=$(git -C "$upstream" rev-parse --absolute-git-dir)
export GIT_WORK_TREE=$PWD
git read-tree "$revision"
git diff --check -- "${files[@]}"
git diff --no-ext-diff --full-index -- "${files[@]}" > "$out/l4yaml-keep-breaks.patch"
sed -i 's/^ $//' "$out/l4yaml-keep-breaks.patch"
git apply --cached --check "$out/l4yaml-keep-breaks.patch"
git apply --stat "$out/l4yaml-keep-breaks.patch"
