#!/usr/bin/env bash
set -euo pipefail
mode=${1:-check}
if [[ ${2:-} != --limited ]];then
    cpus=$(python3 -c 'import os; print(",".join(map(str,sorted(os.sched_getaffinity(0))[:2])))')
    exec nice -n 15 taskset -c "$cpus" bash "$0" "$mode" --limited
fi
cd "$(dirname "$0")"
ulimit -c 0
sha256sum --quiet -c SHA256SUMS
python3 verify.py
if [[ $mode == check ]]; then exit 0; fi
if [[ $mode != install ]];then echo "Expected check or install" >&2; exit 2;fi
if [[ -n ${WORK:-} ]]; then
    mkdir "$WORK"
else
    WORK=$(mktemp -d /var/tmp/vo2651-node.XXXXXXXX)
    trap 'rm -rf -- "$WORK"' EXIT
fi
for route in ordinary reviewed;do
    node install.mjs "$route" "${DICTIONARIES:-$PWD/../../m5/packages}/${route}1" \
        "${VIEWS:-$PWD/../../m6/live/packages}/${route}1" "$WORK/$route" \
        "${TSC_JS:-/app/node_modules/typescript/lib/tsc.js}"
    cmp "$WORK/$route/results.json" "evidence/$route/results.json"
done
python3 ../access.py --node "$WORK"
