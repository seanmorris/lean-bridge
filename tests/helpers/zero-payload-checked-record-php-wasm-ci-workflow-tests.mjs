/**
 * Mutation controls for the dedicated hosted zero-payload PHP-Wasm workflow.
 *
 * @file
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { assertZeroPayloadPhpWasmWorkflow } from "./zero-payload-checked-record-php-wasm-ci-workflow.mjs";

test("zero-payload PHP-Wasm workflow requires pinned inputs and fatal all-route acceptance", async () => {
	const source = await readFile(".github/workflows/zero-payload-checked-record-php-wasm.yml", "utf8");
	assertZeroPayloadPhpWasmWorkflow(source);
	for(const [before, after] of [
		["  workflow_dispatch:\n", "  push:\n  workflow_dispatch:\n"]
		, ["  workflow_dispatch:\n", "  pull_request:\n  workflow_dispatch:\n"]
		, ["contents: read", "contents: write"]
		, ["fetch-depth: 0", "fetch-depth: 1"]
		, ["persist-credentials: false", "persist-credentials: true"]
		, ['node-version: "22.23.5"', 'node-version: "latest"']
		, ["npm ci --ignore-scripts", "npm install"]
		, ["bash scripts/build-lean-runtime.sh", "true missing-runtime"]
		, ["bash scripts/run-zero-payload-checked-record-php-wasm-ci.sh", "true skipped"]
		, ["if-no-files-found: error", "if-no-files-found: ignore"]
		, ["if: always() && steps.acceptance.outcome != 'success'", "if: success()"]
		, ["run: exit 1", "run: exit 0"]
		, ["cancel-in-progress: true", "cancel-in-progress: false"]
	]) {
		const changed = source.replace(before, after); assert.notEqual(changed, source);
		assert.throws(() => assertZeroPayloadPhpWasmWorkflow(changed)
			, undefined, `Workflow mutation: ${before}`);
	}
});
