/**
 * Bind author acceptance to the current release sources and independently
 * prepared runtime, not just two mutually consistent files from a former build.
 *
 * @file
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { canonicalJson } from "../../src/capsule/node.mjs";
import { buildCliNpmPackage } from "../../src/release/cli-npm-package.mjs";

const digest = bytes => createHash("sha256").update(bytes).digest("hex");
export const cliInputFlags = ["--runtime", "--php-wasm-inputs", "--javascript-wasm-inputs", "--javascript-task-inputs"];

/**
 * Repack in a fresh directory and compare the original bytes and full report.
 * Do not install the second build in place of the actual candidate.
 *
 * @param bytes - Original candidate tarball.
 * @param report - Candidate's accompanying packaging report.
 * @param inputs - Independently selected runtime and optional compiler inputs.
 */
export const verifyCliCandidate = async (bytes, report, inputs) => {
	assert.ok(inputs.runtimeRoot, "Candidate verification requires the prepared --runtime directory");
	assert.equal(digest(bytes), report.archive.sha256, "CLI archive differs from its packaging report");
	const scratch = await mkdtemp(join(tmpdir(), "cli-reproduction-"));
	try
	{
		const rebuilt = await buildCliNpmPackage({
			outputRoot: join(scratch, "repacked")
			, runtimeRoot: inputs.runtimeRoot
			, phpWasmInputsRoot: inputs.phpWasmInputsRoot
			, javascriptWasmInputsRoot: inputs.javascriptWasmInputsRoot
			, javascriptTaskInputsRoot: inputs.javascriptTaskInputsRoot
		});
		assert.ok(bytes.equals(await readFile(rebuilt.archive)), "CLI archive does not reproduce from the current sources and prepared runtime");
		assert.equal(digest(canonicalJson(report)), digest(canonicalJson(rebuilt.report)), "CLI report does not match the reproduced package");
	} finally
	{
		await rm(scratch, { recursive: true, force: true });
	}
};
