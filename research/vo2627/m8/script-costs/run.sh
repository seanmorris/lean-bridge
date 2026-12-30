#!/usr/bin/env bash
# Replay the Ruby and Perl cost measurements of M8.
#   bash run.sh check     check the recorded samples and their tables.
#                         Needs Python only.
#   bash run.sh measure   install each verified SDK in turn, the gem and the
#                         Perl distribution, measure again, check the new
#                         records and print their tables.
# A measurement reads these from the environment:
#   ARCHIVES       the directory that holds ordinary1, reviewed1 and
#                  runtime.tgz. Default /app/build/vo2645/archives.
#   RUBIES         Ruby executables with Fiddle, separated by spaces.
#                  Default: ruby.
#   PERL_ROOT      the directory with the four pinned Perls.
#                  Default /app/.toolchains/perl.
#   PERL_PACKAGES  the directory with ROUTE/LeanBridge-Probe-0.001.tar.gz.
#                  Default /app/build/vo2644-perl/pack5.
#   WORK           where to install. Default a new directory under TMPDIR or
#                  /var/tmp, removed afterwards. One installed SDK at a time
#                  needs 260 MB.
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
unset PERL5LIB PERL5OPT RUBYLIB RUBYOPT LD_PRELOAD LD_LIBRARY_PATH
sha256sum --quiet -c SHA256SUMS
python3 verify.py
if [[ $mode == check ]]; then exit 0; fi
if [[ -d ../native/packages && -d ../perl/packages ]]; then
  ARCHIVES=${ARCHIVES:-"$PWD/../native/packages"}
  PERL_PACKAGES=${PERL_PACKAGES:-"$PWD/../perl/packages"}
fi
archives=${ARCHIVES:-/app/build/vo2645/archives}
export PERL_PACKAGES=${PERL_PACKAGES:-/app/build/vo2644-perl/pack5}
if [[ -n ${WORK:-} ]]; then
  work=$WORK
  mkdir "$work"
else
  work=$(mktemp -d "${TMPDIR:-/var/tmp}/vo2651-script-costs.XXXXXXXX")
  trap 'rm -rf -- "$work"' EXIT
fi
ulimit -c 0
# The native control checks each archive against its recorded release, then
# installs the SDK and the Lean runtime beside it. One route at a time.
for route in ordinary reviewed; do
  python3 -c 'import sys; from pathlib import Path; sys.path.insert(0, ".."); from native.control import install; install(sys.argv[1], Path(sys.argv[2]), Path(sys.argv[3]))' \
    "$route" "$archives/${route}1" "$work/sdk-$route"
  python3 run.py "$route" "$work/sdk-$route/package" "$work/records"
  rm -r "$work/sdk-$route"
done
python3 verify.py "$work/records"
python3 verify.py --table "$work/records"
sha256sum --quiet -c SHA256SUMS
echo "Verified M8 Ruby and Perl measurements"
