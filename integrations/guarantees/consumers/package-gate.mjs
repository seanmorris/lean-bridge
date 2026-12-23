/** @file Recheck the two-build handoff before using its packages in an installed client. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { inspectLeanProject } from "../../../src/analyze/lean-project.mjs";
import { identifyBuildEngine } from "../../../src/build/engine-execution-request.mjs";
import { canonicalJson, sha256 } from "../../../src/capsule/node.mjs";
import {
	builderIdentityName, packageSetReceiptName, readBuilderIdentityClaim
	, readReceiptBytes, readVerifiedPackageSetReceipt
} from "../../../src/release/package-set-receipt.mjs";
import { collectReleaseInventory, hashReleaseInventory } from "../../../src/release/reproducibility.mjs";
import { withFixtureSource } from "./fixture-source.mjs";

// Pin the single-target outputs expected by these examples independently
// of the names supplied by the producer in its builder record.
const expectedOutputs = new Map([
	["php-wasm", "php-wasm-build-engine"]
	, ["maven", "native-build-engine-jvm"]
	, ["cargo", "native-build-engine-rust"]
	, ["wit-wasi", "native-build-engine-wit"]
	, ...["php-native", "nuget", "rubygems"].map(key => [key, "native-build-engine-managed"])
	, ...["pypi", "cpan", "c", "cpp"].map(key => [key, "native-build-engine"])
]);

const read = async file => {
	const bytes = await readReceiptBytes(file);
	const value = JSON.parse(bytes);
	assert.equal(canonicalJson(value), bytes.toString(), "Noncanonical evidence: " + file);
	return { value, hash: sha256(bytes) };
};

const checkBuilds = (report, target, receiptSha256, identity) => {
	const builds = report.builds;
	assert.deepEqual(builds.map(build => build.name), ["A", "B"], "Expected two independent builds");
	for(const build of builds)
	{
		assert.equal(build.builder.mode, "isolated", "Build was not isolated");
		assert.ok(["nix", "docker"].includes(build.builder.transport), "Expected Docker or Nix");
		assert.deepEqual(build.builder.outputs, identity.definition.outputs, "Builder outputs differ");
		assert.equal(build.receiptSha256, receiptSha256, "Build receipt differs from the handoff");
		assert.equal(build.artifacts, report.artifacts.length, "Unexpected build file count");
		assert.equal(build.sharedRuntime, null);
		if(target === "php-wasm") assert.match(build.phpWasmInputs.identity, /^[a-f0-9]{64}$/u);
		else assert.equal(build.phpWasmInputs, null);
	}
	assert.deepEqual(builds[0].phpWasmInputs, builds[1].phpWasmInputs, "PHP-Wasm compiler inputs differ");
};

/**
 * Verify consistency, not publisher authenticity. Each example has exactly
 * one target, so evidence for a different release must never be substituted.
 *
 * @param options - Gate root, target, authoring route, example, and bridge revision.
 */
export const verifyPackageGate = async options => {
	const { root, target, route, name, revision } = options;
	const base = join(root, route, name), release = join(base, "release");
	const { value: report, hash: reportSha256 } = await read(join(base, "evidence/reproducibility.json"));
	assert.equal(report.schemaVersion, 1);
	assert.equal(report.kind, "lean-bridge-package-set-reproducibility-report");
	assert.equal(report.result, "passed");
	assert.equal(report.failure, null);
	assert.deepEqual(report.differences, []);
	assert.deepEqual(report.targets, [target], "Unexpected package target");
	assert.deepEqual(report.policy, {
		cleanCommittedSource: true, independentSourceCheckouts: true
		, independentBuildOutputs: true, isolatedBuildsRequired: true
		, byteIdenticalArtifactsRequired: true, externalRegistryWrites: false
	});
	const projectRoot = join(root, "inputs", route, name);
	const sourceTree = await withFixtureSource({ projectRoot, revision, route, name, target }, async (source, expected) => {
		assert.deepEqual(report.source, expected, "Wrong source, route, or bridge revision");
		const project = await inspectLeanProject(source);
		assert.ok(Object.hasOwn(project.configurationRecord.configuration.targets ?? {}, target), "Missing export target: " + target);
		return project.sourceTreeSha256;
	});
	const receiptPath = join(release, packageSetReceiptName);
	const { receipt, result } = await readVerifiedPackageSetReceipt({ receiptPath });
	assert.equal(receipt.source.treeSha256, sourceTree, "Different packaged source");
	const receiptBytes = await readReceiptBytes(receiptPath);
	assert.equal(sha256(receiptBytes), result.receiptSha256);
	const claim = await readBuilderIdentityClaim({
		identityPath: join(release, builderIdentityName), receiptBytes, receipt
	});
	assert.equal(claim.claim, "isolated", "Missing or inconsistent isolated builder record");
	const { identity } = claim;
	assert.deepEqual(identity.targets, [target]);
	assert.deepEqual(identity.routes, [target === "php-wasm" ? "php-wasm" : "native-engine"]);
	assert.ok(expectedOutputs.has(target), "Unknown example target");
	assert.deepEqual(identity.definition.outputs, [expectedOutputs.get(target)], "Wrong engine output");
	assert.equal(identity.definition.engineIdentitySha256, (await identifyBuildEngine(".")).identitySha256, "Different build engine");
	assert.equal(identity.definition.flakeLockSha256, sha256(await readFile("flake.lock")), "Different flake lock");
	checkBuilds(report, target, result.receiptSha256, identity);

	const files = await collectReleaseInventory(release);
	const artifacts = [...files].map(([path, item]) => ({
		path, bytes: item.bytes.length, mode: item.mode, sha256: sha256(item.bytes)
	}));
	assert.deepEqual(report.artifacts, artifacts, "Release inventory changed");
	const inventorySha256 = hashReleaseInventory(artifacts);
	const id = sha256(canonicalJson({ source: report.source, targets: [target], inventorySha256 }));
	const candidate = { id, inventorySha256 };
	assert.deepEqual(report.candidate, candidate, "Release candidate changed");
	const { value: authorization } = await read(join(base, "release-authorization.json"));
	assert.deepEqual(authorization, {
		schemaVersion: 1, kind: "lean-bridge-package-set-authorization"
		, candidate, source: report.source, targets: [target], builds: report.builds
		, reportSha256, handoff: "manual", externalRegistryWrites: false
	}, "Authorization does not match the release");
	return { revision, candidateId: id, reportSha256, receiptSha256: result.receiptSha256 };
};
