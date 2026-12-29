/**
 * Refuse unpinned JVM tools, skipped installed matrices and narrowed failure evidence.
 *
 * @file
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { assertNominalPrimitiveSubtypeJvmWorkflow, nominalPrimitiveSubtypeJvmKotlinZipSha256 } from "./nominal-primitive-subtype-jvm-ci-workflow.mjs";
import { assertNominalPrimitiveSubtypeJvmCiTap, nominalPrimitiveSubtypeJvmCiTestName, parseNominalPrimitiveSubtypeJvmCiArgs } from "./nominal-primitive-subtype-jvm-ci-report.mjs";

test("primitive-base JVM workflow requires four source/API selections on the pinned JDK and Kotlin compiler", async () => {
	const source = await readFile(".github/workflows/nominal-primitive-subtype-jvm.yml", "utf8");
	assertNominalPrimitiveSubtypeJvmWorkflow(source);
	const shell = await readFile("scripts/run-nominal-primitive-subtype-jvm-ci.sh", "utf8");
	for(const command of [
		"for route in ordinary reviewed; do", "for mode in full result-only; do"
		, "export LEAN_BRIDGE_NOMINAL_PRIMITIVE_SUBTYPE_JVM_TEST=1"
		, "export LEAN_BRIDGE_NATIVE_TEST_GLIBC_FLOOR=2.38"
		, "node scripts/check-nominal-primitive-subtype-jvm-ci.mjs"
		, "export LEAN_NUM_THREADS=1 OMP_NUM_THREADS=1 MAKEFLAGS=-j1 CMAKE_BUILD_PARALLEL_LEVEL=1"
		, "tests/helpers/nominal-primitive-subtype-jvm-installed-tests.mjs"
		, "unset CLASSPATH JAVA_TOOL_OPTIONS JDK_JAVA_OPTIONS JDK_JAVAC_OPTIONS _JAVA_OPTIONS JAVA_OPTS KOTLIN_OPTS KOTLIN_RUNNER"
	]) assert.ok(shell.includes(command), command);
	assert.ok(shell.indexOf('mkdir "$output_root"') < shell.indexOf("export LEAN_BRIDGE_NOMINAL_PRIMITIVE_SUBTYPE_JVM_TEST=1"));
	// The same checksummed Kotlin compiler and Java 22.0.2 as the managed JVM consumer job.
	const consumer = await readFile(".github/workflows/consumer-matrix.yml", "utf8");
	assert.ok(consumer.includes("          bash scripts/download-pinned-release-asset.sh kotlin-compiler \"build/kotlin-compiler.zip\"\n"));
	const downloader = await readFile("scripts/download-pinned-release-asset.sh", "utf8");
	assert.ok(downloader.includes(nominalPrimitiveSubtypeJvmKotlinZipSha256));
	assert.ok(consumer.includes("          java-version: '22.0.2'\n"));
});

test("primitive-base JVM workflow rejects unpinned tools and acceptance bypasses", async t => {
	const source = await readFile(".github/workflows/nominal-primitive-subtype-jvm.yml", "utf8");
	const replacements = [
		["  workflow_dispatch:\n", "  push:\n  workflow_dispatch:\n"]
		, ["  workflow_dispatch:\n", "  pull_request:\n  workflow_dispatch:\n"]
		, ["contents: read", "contents: write"]
		, ["fetch-depth: 0", "fetch-depth: 1"]
		, ["persist-credentials: false", "persist-credentials: true"]
		, ['node-version: "22.23.5"', 'node-version: "latest"']
		, ["npm ci --ignore-scripts", "npm install"]
		, ["bash scripts/bootstrap-toolchains.sh --lean-only", "true missing-lean"]
		, ["java-version: '22.0.2'", "java-version: '22'"]
		, ["distribution: temurin", "distribution: zulu"]
		, ["download-pinned-release-asset.sh", "missing-release-asset.sh"]
		, ["kotlin-compiler \"build/kotlin-compiler.zip\"", "unknown-compiler \"build/kotlin-compiler.zip\""]
		, ["bash scripts/download-pinned-release-asset.sh", "true #"]
		, ["        id: acceptance\n", "        id: acceptance\n        if: false\n"]
		, ["        id: acceptance\n", "        id: acceptance\n        continue-on-error: true\n"]
		, ["run-nominal-primitive-subtype-jvm-ci.sh", "missing-matrix.sh"]
		, ["bin/kotlinc\"\n", "bin/kotlinc\" || true\n"]
		, ["source scripts/env.sh", "set +e"]
		, ["if: always()\n", "if: success()\n"]
		, ["build/nominal-primitive-subtype-jvm-ci/\n", "build/nominal-primitive-subtype-jvm-ci/ordinary-full/records/report.json\n"]
		, ["if-no-files-found: error", "if-no-files-found: ignore"]
		, ["steps.acceptance.outcome", "steps.unmeasured.outcome"]
		, ["run: exit 1", "run: exit 0"]
		, ["timeout-minutes: 180", "timeout-minutes: 360"]
		, ["        id: acceptance\n        timeout-minutes: 120", "        id: acceptance\n        timeout-minutes: 1"]
		, ["      LEAN_NUM_THREADS:", "      LEAN_BRIDGE_NATIVE_TEST_GLIBC_FLOOR: 2.36\n      LEAN_NUM_THREADS:"]
		, ["      LEAN_NUM_THREADS:", "      LEAN_BRIDGE_NOMINAL_PRIMITIVE_SUBTYPE_JVM_MODES: full\n      LEAN_NUM_THREADS:"]
		, ["      LEAN_NUM_THREADS:", "      LEAN_BRIDGE_KOTLINC: /usr/bin/kotlinc\n      LEAN_NUM_THREADS:"]
	];
	for(const [before, after] of replacements)
	{
		const changed = source.replace(before, () => after);
		assert.notEqual(changed, source); assert.throws(() => assertNominalPrimitiveSubtypeJvmWorkflow(changed), before);
	}
	assert.equal(replacements.length, 28); t.diagnostic("Twenty-eight workflow bypasses refused");
});

test("primitive-base JVM CI checker refuses incomplete arguments and partial TAP", () => {
	const valid = ["--route", "ordinary", "--mode", "full", "--producer", "a".repeat(40), "--directory", "records", "--tap", "run.tap", "--glibc", "2.38", "--java", "/j/java", "--javac", "/j/javac", "--kotlinc", "/k/kotlinc"];
	assert.equal(parseNominalPrimitiveSubtypeJvmCiArgs(valid).route, "ordinary");
	for(const broken of [valid.slice(2), [...valid, "--route", "reviewed"], valid.map(value => value === "2.38" ? "2.40" : value), valid.map(value => value === "/k/kotlinc" ? "kotlinc" : value), valid.map(value => value === "full" ? "all" : value)])
		assert.throws(() => parseNominalPrimitiveSubtypeJvmCiArgs(broken));
	const name = nominalPrimitiveSubtypeJvmCiTestName("reviewed", "result-only");
	const tap = `TAP version 13\n# Subtest: ${name}\nok 1 - ${name}\n  ---\n  duration_ms: 1.5\n  ...\n1..1\n# tests 1\n# suites 0\n# pass 1\n# fail 0\n# cancelled 0\n# skipped 0\n# todo 0\n# duration_ms 2\n`;
	assertNominalPrimitiveSubtypeJvmCiTap(tap, "reviewed", "result-only");
	assert.throws(() => assertNominalPrimitiveSubtypeJvmCiTap(tap, "ordinary", "result-only"));
	assert.throws(() => assertNominalPrimitiveSubtypeJvmCiTap(tap.replace("ok 1", "not ok 1"), "reviewed", "result-only"));
	assert.throws(() => assertNominalPrimitiveSubtypeJvmCiTap(tap.replace("# skipped 0", "# skipped 1"), "reviewed", "result-only"));
	assert.throws(() => assertNominalPrimitiveSubtypeJvmCiTap(tap.replace(`ok 1 - ${name}`, `ok 1 - ${name} # SKIP`), "reviewed", "result-only"));
});
