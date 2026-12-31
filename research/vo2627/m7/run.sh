#!/usr/bin/env bash
set -euo pipefail
mode=${1:-check}
case "$mode" in check|measure|full) ;; *) echo 'Use check, measure or full' >&2; exit 2;; esac
cd "$(dirname "$0")"
export PACKAGES=${PACKAGES:-$PWD/../m4/packages}
if [[ $mode == check ]]; then
  bash transport/run.sh check
  bash boundary/run.sh check
else
  bash transport/run.sh replay
  bash boundary/run.sh measure
fi
if [[ $mode == full ]]; then
  bash growth/run.sh build
else
  bash growth/run.sh check
fi
echo "Verified M7 $mode"
