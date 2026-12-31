#!/usr/bin/env bash
# Replay the M8 Ruby evidence.
#   bash run.sh check    check the recorded evidence. Needs Node only.
#   bash run.sh replay   install both verified SDKs and the gem offline, and
#                        run every caller again.
# A replay reads these from the environment:
#   ARCHIVES     the directory that holds ordinary1, reviewed1 and runtime.tgz.
#                Default ../native/packages.
#   RUBY         a Ruby 3.1 or later with Fiddle, on x86-64 Linux. Default ruby.
#   RUBY_OTHER   a second Ruby that must observe the same, or empty for none.
#   UNLOAD_RUNS  runs of each unload script. Default 100.
#   NODE         the Node executable. Default node.
#   WORK         where to install. Default a new directory under TMPDIR or
#                /var/tmp, removed afterwards. Two installed SDKs need 510 MB.
set -euo pipefail
mode=${1:-check}
if [[ ${2:-} != --limited ]]; then
  cpus=$(python3 -c 'import os; print(",".join(map(str,sorted(os.sched_getaffinity(0))[:2])))')
  exec nice -n 15 taskset -c "$cpus" bash "$0" "$mode" --limited
fi
python3 -c 'import os; assert len(os.sched_getaffinity(0))<=2 and os.nice(0)>0'
cd "$(dirname "$0")"
case "$mode" in check|replay) ;; *) echo 'Use check or replay' >&2; exit 2;; esac
node=${NODE:-node}
sha256sum --quiet -c SHA256SUMS
"$node" verify.mjs
if [[ $mode == check ]]; then exit 0; fi
archives=${ARCHIVES:-$PWD/../native/packages}
if [[ -d packages && -z ${RUBY_PACKAGES:-} ]]; then export RUBY_PACKAGES="$PWD/packages"; fi
if [[ -n ${RUBY_GLIBC:-} ]]; then
  export RUBY_GLIBC=$(realpath "$RUBY_GLIBC")
  python3 - <<'VERIFY'
import hashlib, json, os
from pathlib import Path
for name, pin in json.loads(Path("../python/glibc239.json").read_text()).items():
    if hashlib.sha256((Path(os.environ["RUBY_GLIBC"])/name).read_bytes()).hexdigest() != pin:
        raise ValueError(name)
VERIFY
fi
ruby=${RUBY:-ruby}
if [[ -n ${WORK:-} ]]; then
  work=$WORK
  mkdir "$work"
else
  work=$(mktemp -d "${TMPDIR:-/var/tmp}/vo2644-ruby.XXXXXXXX")
  trap 'rm -rf -- "$work"' EXIT
fi
ulimit -c 0
export PYTHONDONTWRITEBYTECODE=1
# The native control checks each archive against its recorded release, then
# installs the SDK and the Lean runtime beside it.
for route in ordinary reviewed; do
  python3 -c 'import sys; from pathlib import Path; sys.path.insert(0, ".."); from native.control import install; install(sys.argv[1], Path(sys.argv[2]), Path(sys.argv[3]))' \
    "$route" "$archives/${route}1" "$work/sdk-$route"
done
for route in ordinary reviewed; do
  if [[ $route == ordinary ]]; then other=reviewed; else other=ordinary; fi
  "$ruby" run.rb "$route" "$work/sdk-$route/package" "$work/sdk-$other/package" "$work" ${RUBY_OTHER:+"$RUBY_OTHER"}
done
"$node" verify.mjs evidence "$work"
sha256sum --quiet -c SHA256SUMS
echo "Verified M8 Ruby $mode"
