#!/usr/bin/env bash
set -euo pipefail
mode=${1:-check}
if [[ ${2:-} != --limited ]]; then
  cpus=$(python3 -c 'import os; print(",".join(map(str,sorted(os.sched_getaffinity(0))[:2])))')
  exec nice -n 15 taskset -c "$cpus" bash "$0" "$mode" --limited
fi
cd "$(dirname "$0")"
ulimit -c 0
export PYTHONDONTWRITEBYTECODE=1 LC_ALL=C.UTF-8
unset PERL5LIB PERL5OPT LD_PRELOAD LD_LIBRARY_PATH
case "$mode" in check|build|install) ;; *) echo 'Use check, build or install' >&2; exit 2;; esac
sha256sum --quiet -c SHA256SUMS
python3 verify.py
if [[ "$mode" = check ]]; then exit 0; fi
tmp=$(mktemp -d /var/tmp/vo2644-results.XXXXXXXX)
trap 'rm -rf -- "$tmp"' EXIT
python3 archive.py "$mode" "${NATIVE_PACKAGES:-$PWD/../native/packages}" "${PERL_PACKAGES:-$PWD/packages}" "$tmp/proof"
python3 verify.py "$tmp/proof"
sha256sum --quiet -c SHA256SUMS
