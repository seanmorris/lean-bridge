/** @file Build both GMP variants from source once for a diagnostic runner. */
import { appendFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { privateGmpKit, taskGmpKit } from "../src/build/task-gmp.mjs";

// The producer must run configure, make and make check, even on a host
// with kits configured for another checkout. Never discover a pin on disk.
const environment = { ...process.env };
for(const variant of ["TASK", "PRIVATE"])
	for(const key of ["ROOT", "SHA256"])
		delete environment[`LEAN_BRIDGE_${variant}_GMP_${key}`];

const directory = await mkdtemp(join(process.env.RUNNER_TEMP || tmpdir(), "consumer-gmp-"));
try
{
	const kits = {};
	for(const [variant, build] of [["TASK", taskGmpKit], ["PRIVATE", privateGmpKit]])
	{
		const root = join(directory, variant);
		const start = performance.now();
		const { identity } = await build({ root, environment });
		console.error(variant, identity, Math.round(performance.now() - start), "ms");
		kits[variant] = { root, identity };
	}
	// Only publish a complete pair. The step output carries the independently
	// captured identities, outside both the build and consumer staging trees.
	const json = JSON.stringify(kits);
	if(process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, "kits=" + json + "\n");
	else console.log(json);
}
catch(error)
{
	await rm(directory, { recursive: true, force: true });
	throw error;
}
