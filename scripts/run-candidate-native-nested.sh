#!/usr/bin/env bash
# Run one exact selection from the candidate's native nested-record acceptance.
# GitHub uploads selections independently; a late failure cannot hide earlier proof.
set -euo pipefail
if [[ $# != 3 || ! $1 =~ ^(ordinary|reviewed)$ || ! $2 =~ ^(full|result-only)$ || $3 != /* ]]; then
  echo "Usage: run-candidate-native-nested.sh ordinary|reviewed full|result-only /absolute/new/output" >&2
  exit 2
fi
route=$1
mode=$2
output=$3
candidate=226b7fe8db2bfef130b0587bcfabd9b218e1f759
test "$(git rev-parse HEAD)" = "$candidate"
git diff --quiet HEAD -- src tests scripts
test ! -e "$output"
mkdir "$output"
export LEAN_NUM_THREADS=1 OMP_NUM_THREADS=1 MAKEFLAGS=-j1 CMAKE_BUILD_PARALLEL_LEVEL=1
export LEAN_BRIDGE_NESTED_CHECKED_RECORD_NATIVE_TEST=1 LEAN_BRIDGE_NATIVE_TEST_GLIBC_FLOOR=2.38
test -z "${LEAN_BRIDGE_NESTED_CHECKED_RECORD_NATIVE_PROFILES+x}"
export LEAN_BRIDGE_NESTED_CHECKED_RECORD_NATIVE_MAX_LOAD=12
LEAN_BRIDGE_LEAN_PREFIX=$(lean --print-prefix)
export LEAN_BRIDGE_LEAN_PREFIX
export LEAN_BRIDGE_NESTED_CHECKED_RECORD_NATIVE_ROUTES="$route" LEAN_BRIDGE_NESTED_CHECKED_RECORD_NATIVE_MODES="$mode"
export LEAN_BRIDGE_NESTED_CHECKED_RECORD_NATIVE_OUTPUT="$output/records"
name="installed nested checked-record native packages reproduce and relocate $route $mode"
node --test --test-concurrency=1 --test-reporter=tap --test-name-pattern="^$name$" \
  tests/helpers/nested-checked-record-native-installed-tests.mjs 2>&1 | tee "$output/run.tap"
node scripts/check-nested-checked-record-native-ci.mjs --route "$route" --mode "$mode" \
  --producer "$candidate" --directory "$output/records/$route/$mode" --tap "$output/run.tap" \
  --glibc 2.38 --max-load 12 | tee "$output/verification.json"
git diff --quiet HEAD -- src tests scripts
sha256sum "$output/verification.json"
