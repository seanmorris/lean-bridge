#!/usr/bin/env bash
set -euo pipefail
if [[ ${1:-} != --limited ]]; then
  cpus=$(python3 -c 'import os; print(",".join(map(str,sorted(os.sched_getaffinity(0))[:2])))')
  exec nice -n 15 taskset -c "$cpus" bash "$0" --limited
fi
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1
bash native/run.sh check --limited
bash php/run.sh check --limited
tmp=$(mktemp -d /var/tmp/vo2642-archive.XXXXXXXX)
trap 'rm -rf -- "$tmp"' EXIT
python3 php_package.py "${NATIVE_PACKAGES:-$PWD/native/packages}" "$tmp"
PACKAGES="$tmp" WORK="$tmp/replay" bash php/run.sh replay --limited
