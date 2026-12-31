#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mode=${1:-check}
case "$mode" in check|install|replay) ;; *) echo "Expected check, install or replay" >&2; exit 2;; esac
if [[ ${2:-} != --limited ]]; then
    cpus=$(python3 -c 'import os; print(",".join(map(str, sorted(os.sched_getaffinity(0))[:2])))')
    exec nice -n 15 taskset -c "$cpus" bash ./run.sh "$mode" --limited
fi
export PYTHONDONTWRITEBYTECODE=1
sha256sum --quiet -c SHA256SUMS
python3 verify.py
if [[ $mode == check ]]; then exit 0; fi
ulimit -c 0
export JAVA_HOME=${JAVA_HOME:-/app/.toolchains/jdk22}
export KOTLIN_HOME=${KOTLIN_HOME:-/app/.toolchains/kotlin-2.2.0/kotlinc}
export MAVEN_HOME=${MAVEN_HOME:-/app/.toolchains/apache-maven-3.9.11}
export JVM_GLIBC=${JVM_GLIBC:-/app/build/vo1224-successor-validation.2VOOHNxU/guest-tools/libc}
export JVM_PACKAGES=${JVM_PACKAGES:-"$PWD/packages"}
if [[ -d ../native/packages ]]; then
    export ARCHIVES=${ARCHIVES:-"$PWD/../native/packages"}
else
    export ARCHIVES=${ARCHIVES:-/app/build/vo2645/archives}
fi
export JDK_JAVA_OPTIONS="-XX:ActiveProcessorCount=2 -Xmx512m"
if [[ -n ${WORK:-} ]]; then
    mkdir "$WORK"
else
    WORK=$(mktemp -d "${TMPDIR:-/var/tmp}/vo2643-jvm.XXXXXXXX")
    trap 'rm -rf -- "$WORK"' EXIT
fi
python3 run.py "$WORK" "$mode"
sha256sum --quiet -c SHA256SUMS
