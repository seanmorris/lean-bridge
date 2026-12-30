#!/usr/bin/env bash
# Replay the M7 boundary evidence.
#   bash run.sh check     check the recorded evidence. No package is needed.
#   bash run.sh measure   install the two M4 package pairs and measure again.
# For measure, PACKAGES names a directory that holds ordinary1 and reviewed1,
# and NODE names the Node executable the M4 release record pins when the
# node on PATH is another one.
set -euo pipefail
mode=${1:-check}
if [[ ${2:-} != --limited ]]; then
  cpus=$(python3 -c 'import os; print(",".join(map(str,sorted(os.sched_getaffinity(0))[:2])))')
  exec nice -n 15 taskset -c "$cpus" bash "$0" "$mode" --limited
fi
python3 -c 'import os; assert len(os.sched_getaffinity(0))<=2 and os.nice(0)>0'
cd "$(dirname "$0")"
case "$mode" in check|measure) ;; *) echo 'Use check or measure' >&2; exit 2;; esac
node=${NODE:-node}
sha256sum --quiet -c SHA256SUMS
"$node" verify.mjs
if [[ $mode == check ]]; then exit 0; fi
packages=${PACKAGES:?Set PACKAGES to the directory that holds ordinary1 and reviewed1}
tmp=$(mktemp -d "${TMPDIR:-/var/tmp}/vo2678.XXXXXXXX")
trap 'rm -rf -- "$tmp"' EXIT
ulimit -c 0
for route in ordinary reviewed; do
  pin="../../m4/evidence/$route/release.json"
  cmp "$pin" "$packages/${route}1/release.json"
  "$node" measure.mjs "$route" "$packages/${route}1" "$tmp/$route" "$pin"
  cmp "evidence/$route/boundary.json" "$tmp/$route/boundary.json"
done
"$node" verify.mjs "$tmp"
sha256sum --quiet -c SHA256SUMS
echo "Verified M7 boundary $mode replay"
