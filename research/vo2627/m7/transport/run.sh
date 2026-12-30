#!/usr/bin/env bash
set -euo pipefail
mode=${1:-check}
if [[ ${2:-} != --limited ]]; then
  cpus=$(python3 -c 'import os; print(",".join(map(str,sorted(os.sched_getaffinity(0))[:2])))')
  exec nice -n 15 taskset -c "$cpus" bash "$0" "$mode" --limited
fi
python3 -c 'import os; assert len(os.sched_getaffinity(0))<=2 and os.nice(0)>0'
export LEAN_NUM_THREADS=2 OMP_NUM_THREADS=2
cd "$(dirname "$0")"
case "$mode" in check|replay) ;; *) echo 'Use check or replay' >&2; exit 2;; esac
sha256sum --quiet -c SHA256SUMS
bash ../../m4/run.sh check --limited
node report.mjs | cmp - results.md
if [[ $mode == check ]]; then exit 0; fi
tmp=$(mktemp -d /var/tmp/vo2677.XXXXXXXX)
trap 'rm -rf -- "$tmp"' EXIT
packages=${PACKAGES:-$PWD/../../m4/packages}
for batch in first second; do
  mkdir "$tmp/$batch"
  routes=(ordinary reviewed)
  if [[ $batch == second ]]; then routes=(reviewed ordinary); fi
  for route in "${routes[@]}"; do
    node --experimental-vm-modules experiment.mjs "$route" "$packages" "$tmp/$batch" "$tmp/$batch-$route.json" "$batch"
  done
done
node report.mjs "$tmp" evidence
sha256sum --quiet -c SHA256SUMS
echo "Replayed M7 transport with identical semantics, allocation counters and frames"
