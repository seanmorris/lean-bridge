/** @file Check the final streams of an installed SDK caller, separately from the tools that built it. */
import assert from "node:assert/strict";
import { processBuildRunner } from "../../src/build/process-runner.mjs";

/**
 * Return unmodified stdout only after a successful exit with empty stderr.
 *
 * @param command - Installed application or boundary probe, not a compiler or package tool.
 * @param cwd - Consumer directory.
 * @param env - Original tool-free consumer environment.
 * @param maximumOutputBytes - Existing per-stream limit, defaulting to execFile's 1 MiB.
 * @param timeoutMs - Optional deadline in milliseconds.
 */
export async function runSdkApplication(command, cwd, env, maximumOutputBytes = 1 << 20, timeoutMs = undefined)
{
	const { stdout, stderr } = await processBuildRunner.capture({
		command, args: [], cwd, env, maximumOutputBytes, timeoutMs
	});
	assert.equal(stderr, "", `Unexpected diagnostic from ${command}: ${stderr}`);
	return stdout;
}
