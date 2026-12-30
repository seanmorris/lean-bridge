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
unset LD_LIBRARY_PATH LD_PRELOAD
case "$mode" in check|build|install|measure) ;; *) echo 'Use check, build, install or measure' >&2; exit 2;; esac
sha256sum --quiet -c SHA256SUMS
python3 verify.py
python3 test_verify.py
if [[ $mode == check ]]; then exit 0; fi
tmp=$(mktemp -d /var/tmp/vo2644-archive.XXXXXXXX)
trap 'rm -rf -- "$tmp"' EXIT
packages=${PYTHON_PACKAGES:-$PWD/packages}
if [[ $mode == build ]]; then
  python3 build.py "$tmp/build" "${NATIVE_PACKAGES:-$PWD/../native/packages}" "$packages"/typing_extensions-4.16.0-py3-none-any.whl
  packages="$tmp/build/packages"
fi
python3 install.py "$packages" "$tmp/proof" "$mode"
for route in ordinary reviewed; do
  report="$tmp/proof/$route/results.json"
  if cmp -s "$report" "evidence/$route/results.json"; then
    echo "$route CPython results match glibc 2.39"
  else
    cmp "$report" "evidence/$route/diagnostic236.json"
    echo "$route CPython results match the separate glibc 2.36 diagnostic"
  fi
done
if [[ $mode == measure ]]; then python3 verify.py --table "$tmp/proof"; fi
sha256sum --quiet -c SHA256SUMS
