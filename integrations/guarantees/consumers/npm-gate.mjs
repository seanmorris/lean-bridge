/** @file Check the original release evidence before an npm consumer installs any code. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { verifyPublishManifest } from "../../../src/release/publish-manifest.mjs";
import { withFixtureSource } from "./fixture-source.mjs";

/**
 * Verify both builds and bind their source to this example and bridge revision.
 *
 * @param options - Gate root, authoring route, fixture name, and bridge revision.
 */
export const verifyNpmGate = async options => {
	const { root, route, name, revision } = options;
	const base = join(root, route, name);
	const manifestPath = join(base, "publish-manifest.json");
	const checked = await verifyPublishManifest({ manifestPath, requestedTargets: ["npm"] });
	assert.equal(checked.manifest.kind, "lean-bridge-component-publish-plan");
	const report = JSON.parse(await readFile(join(base, "evidence/reproducibility.json"), "utf8"));
	const projectRoot = join(root, "inputs", route, name);
	await withFixtureSource({ projectRoot, revision, route, name, target: "npm" }, (_, identity) => {
		assert.deepEqual(report.source, identity, "Fixture, route, or bridge revision differs from the gate");
	});
	for(const build of report.builds)
	{
		assert.ok(["nix", "docker", "native-nix", "docker-nix"].includes(build.backend), "Unexpected npm backend: " + build.backend);
		if(build.builder) assert.equal(build.builder.mode, "isolated");
	}
	return report.candidate;
};
