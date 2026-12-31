#!/usr/bin/env bash
set -euo pipefail
mode=${1:-check}
if [[ ${2:-} != --limited ]]; then
  cpus=$(python3 -c 'import os; print(",".join(map(str,sorted(os.sched_getaffinity(0))[:2])))')
  exec nice -n 15 taskset -c "$cpus" bash "$0" "$mode" --limited
fi
python3 -c 'import os; assert len(os.sched_getaffinity(0))<=2 and os.nice(0)>0'
cd "$(dirname "$0")"
case "$mode" in check|install) ;; *) echo 'Use check or install' >&2; exit 2;; esac
sha256sum --quiet -c SHA256SUMS
bash ../m5/run.sh check --limited
node check.mjs | cmp - evidence/protocol.json
if [[ $mode == install ]]; then
  tmp=$(mktemp -d /var/tmp/vo2630.XXXXXXXX)
  trap 'rm -rf -- "$tmp"' EXIT
  node check.mjs "$tmp" "${COPIES:-../m4/packages}" "${DICTIONARIES:-../m5/packages}" | cmp - evidence/install.json
fi
echo "View negotiation controls passed. No live runtime was enabled."
