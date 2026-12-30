#!/usr/bin/env bash
set -euo pipefail
mode=${1:-check}
if [[ ${2:-} != --limited ]]; then
  cpus=$(python3 -c 'import os; print(",".join(map(str,sorted(os.sched_getaffinity(0))[:2])))')
  exec nice -n 15 taskset -c "$cpus" bash "$0" "$mode" --limited
fi
cd "$(dirname "$0")"
case "$mode" in check|install|build|measure) ;; *) echo 'Use check, install, build or measure' >&2; exit 2;; esac
ulimit -c 0
unset LD_LIBRARY_PATH LD_PRELOAD
export PYTHONDONTWRITEBYTECODE=1 RAYON_NUM_THREADS=2 OMP_NUM_THREADS=2 LC_ALL=C TZ=UTC
python3 -c 'import os; assert len(os.sched_getaffinity(0))<=2 and os.nice(0)>0'
sha256sum --quiet -c SHA256SUMS
bash ../native/run.sh check --limited
python3 verify.py
python3 verify.py --table | cmp - times.md
python3 test_verify.py
if [[ $mode == check ]]; then exit 0; fi
tmp=$(mktemp -d /var/tmp/vo2645-wit.XXXXXXXX)
trap 'rm -rf -- "$tmp"' EXIT
native=${NATIVE_PACKAGES:-$PWD/../native/packages}
overlay=${WIT_PACKAGES:-$PWD/packages}
runs=(ordinary1 reviewed1)
action=install
if [[ $mode == build ]]; then
  overlay="$tmp/archives"
  bash build.sh "$overlay" "$native"
  runs+=(ordinary2 reviewed2)
  for run in "${runs[@]}"; do cp "evidence/${run%?}/release.json" "$overlay/$run/"; done
elif [[ $mode == measure ]]; then
  action=measure
fi
for run in "${runs[@]}"; do
  route=${run%?}
  python3 install.py "$action" "$route" "$overlay/$run" "$native/${route}1" "$tmp/$run"
  cmp "evidence/$route/results.json" "$tmp/$run/results.json"
  if [[ $mode != measure ]]; then rm -rf -- "$tmp/$run"; fi
done
if [[ $mode == measure ]]; then
  python3 - "$tmp" <<'PY'
from verify import read, summarize, table
from pathlib import Path
import sys
table({r:summarize(read(Path(sys.argv[1])/(r+'1')/'times.json')) for r in ('ordinary','reviewed')})
PY
fi
sha256sum --quiet -c SHA256SUMS
echo "Verified WIT $mode"
