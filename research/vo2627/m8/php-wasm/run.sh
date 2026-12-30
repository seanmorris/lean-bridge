#!/usr/bin/env bash
# Replay the M8 PHP-Wasm evidence.
#   bash run.sh check    check the recorded evidence. Needs Node only.
#   bash run.sh replay   install both routes from their archives and run
#                        every caller again inside PHP-Wasm on Node.
#   bash run.sh build    build both routes twice from source and require the
#                        recorded release records. See README.md for the inputs.
# A replay reads these from the environment:
#   ARCHIVES  the directory that holds ordinary1 and reviewed1, each with
#             sdk.tgz and release.json, and runtime.tgz.
#             Default /app/build/vo2642-php-wasm/archives.
#   PHP_WASM  the directory of the php-wasm 0.1.0 npm package.
#   NODE      the Node executable. Default node.
#   WORK      where to install. Default a new directory under TMPDIR or
#             /var/tmp, removed afterwards. Two installed packages need 25 MB.
# A build also reads EMSDK, RUNTIME, PHP_HEADERS, STD_OBJECTS and EM_CACHE, as
# build.sh describes them, and needs Lean 4.37.1 and Node 22.24.0 on PATH.
set -euo pipefail
mode=${1:-check}
if [[ ${2:-} != --limited ]]; then
  cpus=$(python3 -c 'import os; print(",".join(map(str,sorted(os.sched_getaffinity(0))[:2])))')
  exec nice -n 15 taskset -c "$cpus" bash "$0" "$mode" --limited
fi
python3 -c 'import os; assert len(os.sched_getaffinity(0))<=2 and os.nice(0)>0'
cd "$(dirname "$0")"
case "$mode" in check|replay|build) ;; *) echo 'Use check, replay or build' >&2; exit 2;; esac
node=${NODE:-node}
sha256sum --quiet -c SHA256SUMS
"$node" verify.mjs
if [[ $mode == check ]]; then exit 0; fi
if [[ -n ${WORK:-} ]]; then
  work=$WORK
  mkdir "$work"
else
  work=$(mktemp -d "${TMPDIR:-/var/tmp}/vo2642-php-wasm.XXXXXXXX")
  trap 'rm -rf -- "$work"' EXIT
fi
ulimit -c 0
export PYTHONDONTWRITEBYTECODE=1
if [[ $mode == build ]]; then
  # Two builds of each route, from a fresh native build of its fixture.
  for route in ordinary reviewed; do
    (cd ../native && bash compile.sh "$work/native-$route" "$route" > "$work/native-$route.log")
    for build in 1 2; do
      bash build.sh "$route" "$work/native-$route/compiler" "$work/$route$build"
      cmp "evidence/$route/release.json" "$work/$route$build/release.json"
    done
    cmp "$work/${route}1/sdk.tgz" "$work/${route}2/sdk.tgz"
  done
  cmp "$work/ordinary1/runtime.tgz" "$work/reviewed1/runtime.tgz"
  echo "Verified M8 PHP-Wasm build"
  exit 0
fi
default=/app/build/vo2642-php-wasm/archives
if [[ -d "$PWD/packages" ]]; then default="$PWD/packages"; fi
archives=${ARCHIVES:-$default}
: "${PHP_WASM:?Set PHP_WASM to the directory of the php-wasm 0.1.0 npm package}"
export PHP_WASM
mkdir "$work/records"
for route in ordinary reviewed; do
  diff -qr "$archives/${route}1" "$archives/${route}2"
  python3 install.py "$route" "$archives/${route}1" "$archives/runtime.tgz" "$work/sdk-$route" > /dev/null
  "$node" run.mjs "$route" "$work/sdk-$route/package" "$archives/${route}1/release.json" "$work/records"
done
"$node" verify.mjs evidence "$work/records"
sha256sum --quiet -c SHA256SUMS
echo "Verified M8 PHP-Wasm $mode"
