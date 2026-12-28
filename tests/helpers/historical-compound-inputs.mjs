/** @file Reconstruct the compound project used by the installed regression receipts. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { inspectLeanProject } from "../../src/analyze/lean-project.mjs";
import { beforeLeanUpgrade } from "./installed-release-source-history.mjs";
import { sha256 } from "./source-history-digest.mjs";

/** Preserve every input except the replacement configuration and the recorded toolchain update. */
export const historicalCompoundInputs = async () => {
	const folder = "tests/fixtures/onboarding/npm-compounds";
	const { inputs } = await inspectLeanProject(folder);
	const toolchain = inputs.find(input => input.path === "lean-toolchain");
	const path = folder + "/lean-toolchain";
	const bytes = await readFile(path);
	assert.equal(sha256(bytes), toolchain.sha256);
	const original = beforeLeanUpgrade(path, bytes);
	assert.equal(original.toString(), "leanprover/lean4:v4.32.2\n");
	return inputs.filter(input => input.path !== "lean-bridge.exports.json")
		.map(input => input === toolchain ? { ...input, bytes: Buffer.byteLength(original), sha256: sha256(original) } : input);
};
