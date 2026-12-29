/**
 * Refuse unpinned WIT tools, skipped installed matrices and narrowed failure evidence.
 *
 * @file
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { assertConsumerMatrixWasmtimeCapiBootstraps } from "./wasmtime-capi-bootstrap.mjs";
import { assertDependentCheckedRecordWitWorkflow } from "./dependent-checked-record-wit-ci-workflow.mjs";

test("dependent checked-record WIT workflow requires four source/API selections and every consumer-matrix Wasmtime installer", async () => {
	const source = await readFile(".github/workflows/dependent-checked-record-wit.yml", "utf8");
	assertDependentCheckedRecordWitWorkflow(source);
	const shell = await readFile("scripts/run-dependent-checked-record-wit-ci.sh", "utf8");
	for(const command of [
		"for route in ordinary-source reviewed-ir result-only-ordinary-source result-only-reviewed-ir; do"
		, "export LEAN_BRIDGE_DEPENDENT_CHECKED_RECORD_WIT_TEST=1"
		, "export LEAN_BRIDGE_NATIVE_TEST_GLIBC_FLOOR=2.38"
		, "node scripts/select-nominal-subtype-wit-ci-tools.mjs"
		, "node --max-old-space-size=3072 scripts/check-dependent-checked-record-wit-ci.mjs"
		, "export LEAN_NUM_THREADS=1 OMP_NUM_THREADS=1 MAKEFLAGS=-j1 CMAKE_BUILD_PARALLEL_LEVEL=1"
		, "tests/helpers/dependent-checked-record-wit-installed-tests.mjs"
		, "export CC LEAN_BRIDGE_WASM_TOOLS LEAN_BRIDGE_WASMTIME_C_API"
	]) assert.ok(shell.includes(command), command);
	assert.ok(shell.indexOf('mkdir "$output_root"') < shell.indexOf("export LEAN_BRIDGE_DEPENDENT_CHECKED_RECORD_WIT_TEST=1"));
	// The same pinned SDK bytes and isolated installer as the consumer matrix.
	const consumer = await readFile(".github/workflows/consumer-matrix.yml", "utf8");
	assertConsumerMatrixWasmtimeCapiBootstraps(consumer);
	assert.ok(consumer.includes("          bash scripts/bootstrap-toolchains.sh --wasm-tools-only\n"));
});

test("dependent checked-record checked-record WIT workflow rejects unpinned tools and acceptance bypasses", async t => {
	const source = await readFile(".github/workflows/dependent-checked-record-wit.yml", "utf8");
	const replacements = [
		["  workflow_dispatch:\n", "  push:\n  workflow_dispatch:\n"]
		, ["  workflow_dispatch:\n", "  pull_request:\n  workflow_dispatch:\n"]
		, ["contents: read", "contents: write"]
		, ["    runs-on: ubuntu-24.04", "    runs-on: ubuntu-latest"]
		, ["fetch-depth: ${{ inputs.shallow_checkout && 1 || 0 }}", "fetch-depth: 1"]
		, ["persist-credentials: false", "persist-credentials: true"]
		, ['node-version: "22.23.5"', 'node-version: "latest"']
		, ["npm ci --ignore-scripts", "npm install"]
		, ["bash scripts/bootstrap-toolchains.sh --lean-only", "true missing-lean"]
		, ["bash scripts/bootstrap-toolchains.sh --wasm-tools-only 2>&1 | tee -a build/dependent-checked-record-wit-toolchain.log\n", ""]
		, ["download-pinned-release-asset.sh", "missing-release-asset.sh"]
		, ["wasmtime-c-api", "unknown-wasmtime-c-api"]
		, ["mv -T", "mkdir -p"]
		, ["        id: acceptance\n", "        id: acceptance\n        if: false\n"]
		, ["        id: acceptance\n", "        id: acceptance\n        continue-on-error: true\n"]
		, ["run-dependent-checked-record-wit-ci.sh", "missing-matrix.sh"]
		, ['"$PWD/build/wasmtime-c-api"\n', '"$PWD/build/wasmtime-c-api" || true\n']
		, ['"/usr/bin/cc"', '"$(command -v cc)"']
		, ['"$PWD/.toolchains/wasm-tools/bin/wasm-tools"', '"$(command -v wasm-tools)"']
		, ["source scripts/env.sh", "set +e"]
		, ["if: always()\n", "if: success()\n"]
		, ["build/dependent-checked-record-wit-ci/\n", "build/dependent-checked-record-wit-ci/ordinary-source/records/report.json\n"]
		, ["            build/dependent-checked-record-wit-toolchain.log\n", ""]
		, ["if-no-files-found: error", "if-no-files-found: ignore"]
		, ["steps.acceptance.outcome", "steps.unmeasured.outcome"]
		, ["run: exit 1", "run: exit 0"]
		, ["timeout-minutes: 180", "timeout-minutes: 360"]
		, ["        id: acceptance\n        timeout-minutes: 120", "        id: acceptance\n        timeout-minutes: 1"]
		, ["      LEAN_NUM_THREADS:", "      LEAN_BRIDGE_NATIVE_TEST_GLIBC_FLOOR: 2.36\n      LEAN_NUM_THREADS:"]
		, ["      LEAN_NUM_THREADS:", "      LEAN_BRIDGE_DEPENDENT_CHECKED_RECORD_WIT_MODES: full\n      LEAN_NUM_THREADS:"]
		, ["      LEAN_NUM_THREADS:", "      LEAN_BRIDGE_WASMTIME_C_API: /usr/lib/wasmtime\n      LEAN_NUM_THREADS:"]
		, ["      LEAN_NUM_THREADS:", "      CC: /usr/bin/clang\n      LEAN_NUM_THREADS:"]
	];
	for(const [before, after] of replacements)
	{
		const changed = source.replace(before, () => after);
		assert.notEqual(changed, source, before); assert.throws(() => assertDependentCheckedRecordWitWorkflow(changed), before);
	}
	assert.equal(replacements.length, 32); t.diagnostic("Thirty-two workflow bypasses refused");
});
