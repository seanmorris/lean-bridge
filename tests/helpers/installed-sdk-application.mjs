/** @file Check the final streams of an installed SDK caller, separately from the tools that built it. */
import assert from "node:assert/strict";
import { processBuildRunner } from "../../src/build/process-runner.mjs";

const checkedApplication = async options => {
	const result = await processBuildRunner.capture(options);
	assert.equal(result.stderr, "", `Unexpected diagnostic from ${options.command}: ${result.stderr}`);
	return result;
};

/**
 * Keep the full execution record for corpus receipts, including JVM replays.
 *
 * @param command - Installed consumer or runtime host.
 * @param args - Arguments for this consumer invocation.
 * @param cwd - Consumer directory.
 * @param env - Original isolated runtime environment.
 * @param timeoutMs - Preserve the caller's deadline for the installed program.
 */
export function runCorpusApplication(command, args, cwd, env, timeoutMs = 180_000)
{
	return checkedApplication({ command, args, cwd, env, timeoutMs });
}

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
	const { stdout } = await checkedApplication({
		command, args: [], cwd, env, maximumOutputBytes, timeoutMs
	});
	return stdout;
}
