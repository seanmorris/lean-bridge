/** @file Stage the same runtime dependency graph for every isolated Wasm mutation probe. */
import { readFile } from "node:fs/promises";
import { processBuildRunner } from "../../src/build/process-runner.mjs";
import { saveLakeFile } from "./lake-workspace.mjs";

/**
 * Copy the probe dependencies and return the original sources for restoration.
 *
 * @param directory - Private directory containing the compiled fixture.
 */
export async function prepareOwnedWasmProbe(directory)
{
	const files = {};
	for(const path of [
		...["calls", "bindings", "values", "scalars", "registry", "borrow-registry", "callbacks"]
			.map(name => "src/release/owned-wasm-" + name + ".mjs")
		, "src/abi/component-scalars.mjs", "src/abi/owned-wasm-control.mjs"
		, "src/abi/component-callables.mjs", "src/binding-ir/default-value.mjs"
	]) {
		files[path] = await readFile(path, "utf8");
		await saveLakeFile(directory, path, files[path]);
	}
	const run = async args => {
		try
		{ return await processBuildRunner.capture({ command: process.execPath, args, cwd: directory, timeoutMs: 60000 }); }
		catch(error)
		{
			// Negative controls inspect the original rejection and its exact stderr.
			if(args.length !== 1 || !error.details?.stderr) throw error;
			throw new Error("Wasm semantic baseline failed: " + error.details.stderr, { cause: error });
		}
	};
	return { files, run };
}
