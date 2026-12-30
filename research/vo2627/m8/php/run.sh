#!/usr/bin/env bash
# Replay the M8 PHP evidence.
#   bash run.sh check    check the recorded evidence. Needs Node only.
#   bash run.sh replay   install the PHP FFI client beside both native
#                        packages and run every caller again.
#   bash run.sh zend     build the Zend extension against both packages and
#                        run its checks again. Needs a C compiler.
# A replay or a Zend run reads these from the environment:
#   PACKAGES   the directory that holds ordinary1 and reviewed1, each with
#              lib, include and metadata. Default /app/build/vo2645/installed.
#   PHP        a 64-bit PHP 8.2 or later with FFI. Default php.
#   PHP_OTHER  for replay: a second PHP that must observe the same, or
#              empty for none.
#   PHP_CONFIG for zend: the php-config of that PHP. Default the one beside it.
#   CC         for zend: the C compiler. Default cc.
#   UNLOAD_RUNS for zend: runs of each unload script. Default 100.
#   NODE       the Node executable. Default node.
#   WORK       where to install. Default a new directory under TMPDIR or
#              /var/tmp, removed afterwards.
set -euo pipefail
mode=${1:-check}
if [[ ${2:-} != --limited ]]; then
  cpus=$(python3 -c 'import os; print(",".join(map(str,sorted(os.sched_getaffinity(0))[:2])))')
  exec nice -n 15 taskset -c "$cpus" bash "$0" "$mode" --limited
fi
python3 -c 'import os; assert len(os.sched_getaffinity(0))<=2 and os.nice(0)>0'
cd "$(dirname "$0")"
case "$mode" in check|replay|zend) ;; *) echo 'Use check, replay or zend' >&2; exit 2;; esac
node=${NODE:-node}
sha256sum --quiet -c SHA256SUMS
"$node" verify.mjs
if [[ $mode == check ]]; then exit 0; fi
packages=${PACKAGES:-/app/build/vo2645/installed}
php=${PHP:-php}
if [[ -n ${WORK:-} ]]; then
  work=$WORK
  mkdir "$work"
else
  work=$(mktemp -d "${TMPDIR:-/var/tmp}/vo2642.XXXXXXXX")
  trap 'rm -rf -- "$work"' EXIT
fi
ulimit -c 0
for route in ordinary reviewed; do
  package="$packages/${route}1"
  # The C headers are the source the client reads. They must be the recorded ones.
  for header in probe-graph-types.h probe-graph.h probe.h views.h; do
    recorded=$("$node" -e 'const [file, name] = process.argv.slice(1); console.log(JSON.parse(require("node:fs").readFileSync(file)).package[name])' "evidence/ffi/$route.json" "include/$header")
    echo "$recorded  $package/include/$header" | sha256sum --quiet -c -
  done
  if [[ $mode == replay ]]; then
    "$php" run.php "$route" "$package" "$work" ${PHP_OTHER:+"$PHP_OTHER"}
  else
    PHP_CONFIG=${PHP_CONFIG:-$(dirname "$(command -v "$php")")/php-config} "$php" zend/run.php "$route" "$package" "$work"
  fi
done
"$node" verify.mjs evidence "$work"
sha256sum --quiet -c SHA256SUMS
echo "Verified M8 PHP $mode"
