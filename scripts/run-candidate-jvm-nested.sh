#!/usr/bin/env bash
# One exact candidate Maven selection. The workflow retains each selection independently.
set -euo pipefail
if [[ $# != 3 || ! $1 =~ ^(ordinary|reviewed)$ || ! $2 =~ ^(full|result-only)$ || $3 != /* ]]; then
  echo "Usage: run-candidate-jvm-nested.sh ordinary|reviewed full|result-only /absolute/new/output" >&2
  exit 2
fi
route=$1 mode=$2 output=$3
candidate=226b7fe8db2bfef130b0587bcfabd9b218e1f759
observer=()
if [[ ${NESTED_MAVEN_REPAIR:-false} == true ]]; then
  candidate=f3376a057d6bef9e0a88ea157d7e21c4245dfcf9
  observer=(--import "$GITHUB_WORKSPACE/verifier/scripts/observe-nested-maven-build.mjs")
  export LEAN_BRIDGE_NESTED_MAVEN_CAPTURES="$output/captures"
fi
test "$(git rev-parse HEAD)" = "$candidate"
git diff --quiet HEAD -- src tests scripts
for tool in "$LEAN_BRIDGE_JAVA" "$LEAN_BRIDGE_JAVAC" "$LEAN_BRIDGE_KOTLINC" "$LEAN_BRIDGE_JAR"; do
  test -x "$tool"
done
unset CLASSPATH JAVA_TOOL_OPTIONS JDK_JAVA_OPTIONS JDK_JAVAC_OPTIONS _JAVA_OPTIONS JAVA_OPTS KOTLIN_OPTS KOTLIN_RUNNER
mkdir "$output"
if (( ${#observer[@]} )); then mkdir "$LEAN_BRIDGE_NESTED_MAVEN_CAPTURES"; fi
export LEAN_BRIDGE_NESTED_CHECKED_RECORD_JVM_TEST=1 LEAN_BRIDGE_NATIVE_TEST_GLIBC_FLOOR=2.38
export LEAN_BRIDGE_NESTED_CHECKED_RECORD_JVM_ROUTES="$route" LEAN_BRIDGE_NESTED_CHECKED_RECORD_JVM_MODES="$mode"
export LEAN_BRIDGE_NESTED_CHECKED_RECORD_JVM_OUTPUT="$output/records"
LEAN_BRIDGE_LEAN_PREFIX=$(lean --print-prefix)
export LEAN_BRIDGE_LEAN_PREFIX
name="installed nested checked-record JVM packages reproduce and relocate $route $mode"
node "${observer[@]}" --test --test-concurrency=1 --test-reporter=tap --test-name-pattern="^$name$" \
  tests/helpers/nested-checked-record-jvm-installed-tests.mjs 2>&1 | tee "$output/run.tap"
node scripts/check-nested-checked-record-jvm-ci.mjs --route "$route" --mode "$mode" \
  --producer "$candidate" --directory "$output/records/$route/$mode" --tap "$output/run.tap" --glibc 2.38 \
  --java "$LEAN_BRIDGE_JAVA" --javac "$LEAN_BRIDGE_JAVAC" --kotlinc "$LEAN_BRIDGE_KOTLINC" | tee "$output/verification.json"
git diff --quiet HEAD -- src tests scripts
sha256sum "$output/verification.json"
if (( ${#observer[@]} )); then node "$GITHUB_WORKSPACE/verifier/scripts/check-repaired-nested-maven.mjs" "$route" "$mode" "$output"; fi
