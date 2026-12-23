/** @file Check the original release evidence before an npm consumer installs any code. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { inspectLeanProject } from "../../../src/analyze/lean-project.mjs";
import { identifyBuildEngine } from "../../../src/build/engine-execution-request.mjs";
import { sha256 } from "../../../src/capsule/node.mjs";
import { packageSetReceiptName, readVerifiedPackageSetReceipt } from "../../../src/release/package-set-receipt.mjs";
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
	const { candidate, evidence, authorizedArtifacts } = checked.authorizationDocument;
	const bytes = await readFile(join(base, "evidence/reproducibility.json"));
	assert.equal(sha256(bytes), evidence.reportSha256, "The build report changed during verification");
	const report = JSON.parse(bytes);
	const projectRoot = join(root, "inputs", route, name);
	const artifacts = new Map(authorizedArtifacts.map(item => [item.path, item.sha256]));
	const receiptFile = "packages/npm/" + packageSetReceiptName;
	const { receipt, result } = await readVerifiedPackageSetReceipt({ receiptPath: join(base, "release", receiptFile) });
	assert.equal(result.receiptSha256, artifacts.get(receiptFile), "Unexpected package-set receipt");
	await withFixtureSource({ projectRoot, revision, route, name, target: "npm" }, async (source, identity) => {
		assert.deepEqual(report.source, identity, "Fixture, route, or bridge revision differs from the gate");
		const captured = await inspectLeanProject(source);
		assert.ok(Object.hasOwn(captured.configurationRecord.configuration.targets ?? {}, "npm"), "Missing export target: npm");
		assert.equal(receipt.source.treeSha256, captured.sourceTreeSha256, "Different packaged source");
	});
	const engine = await identifyBuildEngine(".");
	for(const build of report.builds)
	{
		assert.equal(build.engineIdentitySha256, engine.identitySha256, "Different build engine");
		assert.ok(["nix", "docker", "native-nix", "docker-nix"].includes(build.backend), "Unexpected npm backend: " + build.backend);
		if(build.builder) assert.equal(build.builder.mode, "isolated");
	}
	return {
		identity: { revision, candidateId: candidate.id, reportSha256: evidence.reportSha256 }
		, artifacts
	};
};
