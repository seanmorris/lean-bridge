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
export PYTHONDONTWRITEBYTECODE=1 LEAN_NUM_THREADS=2 OMP_NUM_THREADS=2 MAKEFLAGS=-j2
export LC_ALL=C TZ=UTC CARGO_NET_OFFLINE=true CARGO_BUILD_JOBS=2
python3 -c 'import os; assert len(os.sched_getaffinity(0)) <= 2 and os.nice(0) > 0'
sha256sum --quiet -c SHA256SUMS
bash ../../m6/live/run.sh check --limited
python3 verify.py
python3 cost.py | cmp - times.md
if [[ $mode == check ]]; then exit 0; fi
export PATH="${RUST_BIN:-/app/.toolchains/rust-1.90.0/bin}:$PATH"
tmp=$(mktemp -d /var/tmp/vo2645.XXXXXXXX)
trap 'rm -rf -- "$tmp"' EXIT
inputs=${NATIVE_PACKAGES:-$PWD/packages}
runs=(ordinary1 reviewed1)
if [[ $mode == build ]]; then
  export ELAN_HOME=${ELAN_HOME:-/app/.toolchains/elan} ELAN_TOOLCHAIN=leanprover/lean4:v4.37.1
  export PATH="$ELAN_HOME/bin:$PATH" CARGO_HOME=${CARGO_HOME:-/app/.toolchains/cargo-copied}
  inputs="$tmp/archives"
  mkdir "$inputs"
  bash runtime.sh "$inputs"
  runs+=(ordinary2 reviewed2)
  for run in "${runs[@]}"; do
    route=${run%?}
    root="$tmp/build-$run"
    bash compile.sh "$root" "$route"
    bash package.sh "$root" "$route" "$inputs/$run"
    cmp "evidence/$route/release.json" "$inputs/$run/release.json"
    rm -rf -- "$root"
    test ! -e "$root"
  done
  for route in ordinary reviewed; do diff -qr "$inputs/${route}1" "$inputs/${route}2"; done
fi
for run in "${runs[@]}"; do
  route=${run%?}
  cmp "evidence/$route/release.json" "$inputs/$run/release.json"
  python3 control.py install "$route" "$inputs/$run" "$tmp/$run"
  python3 exercise.py "$tmp/$run"
  cmp "evidence/$route/results.json" "$tmp/$run/results.json"
  if [[ $mode == measure ]]; then python3 cost.py "$tmp/$run" "$tmp/$run.json"; fi
  echo "$run matched"
done
sha256sum --quiet -c SHA256SUMS
echo "Verified native $mode"
