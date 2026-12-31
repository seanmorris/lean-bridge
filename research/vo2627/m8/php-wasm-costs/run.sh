#!/usr/bin/env bash
# Replay the PHP-Wasm cost measurements on Node.
#   bash run.sh check     check the recorded samples and their tables.
#                         Needs Python only.
#   bash run.sh measure   install each route's wasm32 package from its
#                         archives, measure again, check the new records and
#                         print their tables.
# A measurement reads these from the environment:
#   ARCHIVES    the directory that holds ordinary1 and reviewed1, each with
#               sdk.tgz and release.json, and runtime.tgz. Default
#               ../php-wasm/packages if it exists, else
#               /app/build/vo2642-php-wasm/archives.
#   PHP_WASM    the directory of the php-wasm 0.1.0 npm package.
#   NODE        the Node executable. Default node.
#   PROCESSES   timing processes for each way of loading. Default 9.
#   LIFECYCLES  lifecycle processes for each way of loading. Default 3.
#   WORK        where to install. Default a new directory under TMPDIR or
#               /var/tmp, removed afterwards. Two installed packages need
#               25 MB.
set -euo pipefail
mode=${1:-check}
if [[ ${2:-} != --limited ]]; then
  cpus=$(python3 -c 'import os; print(",".join(map(str,sorted(os.sched_getaffinity(0))[:2])))')
  exec nice -n 15 taskset -c "$cpus" bash "$0" "$mode" --limited
fi
python3 -c 'import os; assert len(os.sched_getaffinity(0))<=2 and os.nice(0)>0'
cd "$(dirname "$0")"
case "$mode" in check|measure) ;; *) echo 'Use check or measure' >&2; exit 2;; esac
export PYTHONDONTWRITEBYTECODE=1 LC_ALL=C.UTF-8
sha256sum --quiet -c SHA256SUMS
# The record is checked as it was taken, whatever a replay is asked to run.
env -u PROCESSES -u LIFECYCLES python3 verify.py
if [[ $mode == check ]]; then exit 0; fi
default=/app/build/vo2642-php-wasm/archives
if [[ -d ../php-wasm/packages ]]; then default="$PWD/../php-wasm/packages"; fi
archives=${ARCHIVES:-$default}
: "${PHP_WASM:?Set PHP_WASM to the directory of the php-wasm 0.1.0 npm package}"
export PHP_WASM NODE=${NODE:-node}
if [[ -n ${WORK:-} ]]; then
  work=$WORK
  mkdir "$work"
else
  # Only this directory, which this run made itself, is removed afterwards.
  work=$(mktemp -d "${TMPDIR:-/var/tmp}/vo2651-php-wasm-costs.XXXXXXXX")
  trap 'rm -rf -- "$work"' EXIT
fi
ulimit -c 0
# The installer checks each archive against its recorded release first.
for route in ordinary reviewed; do
  python3 ../php-wasm/install.py "$route" "$archives/${route}1" "$archives/runtime.tgz" "$work/sdk-$route" > /dev/null
  python3 run.py "$route" "$work/sdk-$route/package" "$work/records"
done
python3 verify.py "$work/records"
python3 verify.py --table "$work/records"
sha256sum --quiet -c SHA256SUMS
echo "Verified PHP-Wasm cost measurements"
