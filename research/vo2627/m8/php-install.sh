#!/usr/bin/env bash
set -euo pipefail
if [[ ${1:-} != --limited ]]; then
  cpus=$(python3 -c 'import os; print(",".join(map(str,sorted(os.sched_getaffinity(0))[:2])))')
  exec nice -n 15 taskset -c "$cpus" bash "$0" --limited "$@"
fi
shift
mode=${1:-replay}
if [[ $# -gt 1 || ( $mode != replay && $mode != zend ) ]]; then
  echo 'Use bash php-install.sh [replay|zend]' >&2
  exit 2
fi
ulimit -c 0
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1
bash native/run.sh check --limited
bash php/run.sh check --limited
python3 php-replay/check.py
tmp=$(mktemp -d /var/tmp/vo2642-archive.XXXXXXXX)
trap 'rm -rf -- "$tmp"' EXIT
python3 php_package.py "${NATIVE_PACKAGES:-$PWD/native/packages}" "$tmp"
PACKAGES="$tmp" WORK="$tmp/replay" bash php/run.sh "$mode" --limited
if [[ $mode == zend ]]; then
  python3 php-replay/check.py "$tmp/replay"
fi
