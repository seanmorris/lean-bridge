/**
 * Run publication's Nix requests through the CI engine or the same local entry point.
 *
 * @file
 */
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { executeComponentEngineRequest } from "../../src/build/component-engine.mjs";
import { processBuildRunner } from "../../src/build/process-runner.mjs";

export const npmEngineRunner = { capture: async request => {
	if(request.command !== "nix") return processBuildRunner.capture(request);
	if(request.args[0] === "--version") return { stdout: "nix (Nix) 2.24.11\n", stderr: "", code: 0 };
	assert.ok(request.args.includes("run"));
	const flag = name => request.args[request.args.indexOf(name) + 1];
	const external = process.env.LEAN_BRIDGE_LAKE_ENGINE;
	if(external) return processBuildRunner.capture({
		command: resolve(external)
		, args: [
			"--request", flag("--request")
			, "--component", flag("--component")
			, "--output", flag("--output")
			, "--backend", "native-nix"
		]
		, timeoutMs: 180000
	});
	await executeComponentEngineRequest({
		requestPath: flag("--request")
		, inputRoot: flag("--component")
		, outputRoot: flag("--output")
		, engineRoot: flag("--engine")
		, backend: "native-nix"
	});
	return { stdout: "", stderr: "", code: 0 };
} };
