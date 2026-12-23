/** @file Check client gate replay using inert archives and real, independent source clones. */
import assert from "node:assert/strict";
import { copyFile, cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { inspectLeanProject } from "../../../src/analyze/lean-project.mjs";
import { identifyBuildEngine } from "../../../src/build/engine-execution-request.mjs";
import { canonicalJson, sha256 } from "../../../src/capsule/node.mjs";
import { tarGzipPackingIdentity } from "../../../src/release/deterministic-archive.mjs";
import {
	packageSetReceiptName, readVerifiedPackageSetReceipt, writeBuilderIdentity, writePackageSetReceipt
} from "../../../src/release/package-set-receipt.mjs";
import { runPackageSetReproducibilityGate } from "../../../src/release/package-set-reproducibility-gate.mjs";
import { createPackageSetHandoff } from "../../../tests/helpers/package-set.mjs";
import { withFixtureSource } from "./fixture-source.mjs";
import { verifyNpmGate } from "./npm-gate.mjs";
import { verifyPackageGate } from "./package-gate.mjs";
import { collectTarget } from "./collect-target.mjs";

test("owned npm replay explains packing drift without authorizing a matching environment", async t => {
	const root = await mkdtemp(join(tmpdir(), "packing-replay-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const local = await tarGzipPackingIdentity();
	for(const name of ["borrow", "transfer"])
	{
		const route = "ordinary";
		const runtime = join(root, route, name, "release/packages/npm/runtime/package");
		await mkdir(runtime, { recursive: true });
		const path = join(runtime, "runtime-identity.json");
		const replay = () => verifyNpmGate({ root, route, name });
		await writeFile(path, canonicalJson({ packing: { ...local, nodeVersion: "0.0.0", zlibVersion: "other" } }));
		await assert.rejects(replay, /nodeVersion: recorded "0\.0\.0", local .*zlibVersion: recorded "other"/u);
		await writeFile(path, canonicalJson({ packing: { ...local, nodeVersion: "unexpected\noutput" } }));
		await assert.rejects(replay, /nodeVersion: recorded missing or invalid, local/u);
		await writeFile(path, canonicalJson({ packing: local }));
		await assert.rejects(replay, /publish-manifest\.json/u);
	}
});

const setup = async (t, target, mismatch) => {
	const root = await mkdtemp(join(tmpdir(), "replay-client-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const route = "ordinary", name = "intervals", revision = "a".repeat(40);
	const projectRoot = join(root, "inputs", route, name);
	const outputRoot = join(root, route, name);
	await cp(new URL("../intervals/", import.meta.url), projectRoot, { recursive: true });
	const options = { root, route, name, revision, target };
	const fixture = await createPackageSetHandoff(t);
	const packages = fixture.receipt.packages.filter(pkg => pkg.target === target);
	const profiles = fixture.receipt.profiles.filter(p => p.id === packages[0].profile);
	const php = target === "php-wasm";
	const settings = join(projectRoot, "lean-bridge.exports.json");
	const config = JSON.parse(await readFile(settings));
	const namePrefix = target === "maven" ? "org.leanbridge:" : target === "php-native" ? "example/" : "";
	const version = "1.0.0";
	if(mismatch !== "target")
		config.targets = { [target]: php
			? { npm: { name: "@example/intervals", version }, composer: { name: "example/intervals", version } }
			: target === "cpan" ? { module: "LeanBridge::Intervals", version: "1.000" } : { name: namePrefix + name, version } };
	await writeFile(settings, canonicalJson(config));
	const suffix = { maven: "-jvm", cargo: "-rust", "wit-wasi": "-wit", nuget: "-managed", rubygems: "-managed", "php-native": "-managed" };
	const output = php ? "php-wasm-build-engine" : "native-build-engine" + (suffix[target] ?? "");
	const definition = {
		engineIdentitySha256: mismatch === "engine" ? "a".repeat(64) : (await identifyBuildEngine(".")).identitySha256
		, flakeLockSha256: sha256(await readFile("flake.lock"))
		, outputs: [mismatch === "output" ? "native-build-engine-managed" : output]
	};
	const stale = join(root, "php-source");
	if(mismatch === "source")
	{
		await cp(projectRoot, stale, { recursive: true });
		const path = join(stale, "lean-bridge.exports.json");
		const config = JSON.parse(await readFile(path));
		config.targets = { "php-native": { name: "example/intervals", version: "1.0.0" } };
		await writeFile(path, canonicalJson(config));
	}
	const sources = new Set();
	const build = async ({ projectRoot: source, outputRoot: release }) => {
		sources.add(source);
		for(const { path } of packages.flatMap(p => p.artifacts))
		{
			await mkdir(dirname(join(release, path)), { recursive: true });
			await copyFile(join(fixture.root, path), join(release, path));
		}
		const { sourceTreeSha256 } = await inspectLeanProject(mismatch === "source" ? stale : source);
		const receipt = await writePackageSetReceipt({
			...fixture.receipt
			, root: release, profiles, packages
			, source: { treeSha256: sourceTreeSha256 }
		});
		const identity = await writeBuilderIdentity({
			root: release, mode: "isolated", routes: [php ? "php-wasm" : "native-engine"]
			, targets: [target], source: receipt.source, definition
		});
		return {
			backend: "docker-nix"
			, builder: { mode: "isolated", identity, run: { transport: "docker" } }
			, phpWasmInputs: php ? { identity: "1".repeat(64) } : null
		};
	};
	const gate = await withFixtureSource({ ...options, projectRoot }, source =>
		runPackageSetReproducibilityGate({ projectRoot: source, outputRoot, targets: [target], build }));
	assert.equal(sources.size, 2);
	return { options, gate };
};

for(const target of ["c", "cpp", "php-native", "php-wasm", "cpan", "cargo", "nuget", "maven", "rubygems", "pypi", "wit-wasi"])
{
	test(target + ": bind client evidence to the actual handoff", async t => {
		const { options, gate } = await setup(t, target);
		const checked = await verifyPackageGate(options);
		assert.equal(checked.candidateId, gate.candidate.id);
		assert.equal(checked.reportSha256, gate.reportSha256);
	});
}

for(const [change, reason] of [
	["engine", /Different build engine/u]
	, ["output", /Wrong engine output/u]
	, ["source", /Different packaged source/u]
	, ["target", /Missing export target: maven/u]
]){
	test("maven: rejects matching builds with the wrong " + change, async t => {
		const { options } = await setup(t, "maven", change);
		await assert.rejects(verifyPackageGate(options), reason);
	});
}

test("only run clients for verified candidates and bind both JVM languages to the same release", async t => {
	const { options: { target, root, revision }, gate } = await setup(t, "maven");
	const { receipt, result } = await readVerifiedPackageSetReceipt({ receiptPath: join(gate.release, packageSetReceiptName) });
	const records = JSON.parse(await readFile(new URL("jvm-intervals-evidence.json", import.meta.url)));
	const calls = [];
	const run = (script, path, route, language, name) => {
		calls.push([script, path, route, language, name]);
		const row = records.find(r => r.language === language && r.route === route);
		return {
			...row
			, receiptSha256: result.receiptSha256
			, archives: receipt.packages[0].artifacts
			, bindingIrSha256: receipt.profiles[0].bindingIrSha256
		};
	};
	const summary = await collectTarget(target, root, join(root, "checked"), { run, revision });
	assert.deepEqual(calls, ["java", "kotlin"].map(language => ["jvm", gate.release, "ordinary", language, "intervals"]));
	assert.equal(summary.issues.length, 14);
	assert.equal(summary.matches.length, 2);
	for(const item of summary.matches) assert.deepEqual(item.candidate, {
		revision, candidateId: gate.candidate.id, reportSha256: gate.reportSha256
	});
	const stale = await collectTarget(target, root, join(root, "stale"), { run, revision: "b".repeat(40) });
	assert.equal(stale.issues.length, 16);
	assert.equal(stale.issues.filter(issue => /Wrong source/u.test(issue.message)).length, 2);
	assert.equal(calls.length, 2, "A different revision must stop execution");
});

test("evidence from another source, a host build, or an altered release cannot stand in", async t => {
	const { options, gate } = await setup(t, "php-wasm");
	const report = await readFile(gate.report);
	const auth = await readFile(gate.authorization);
	await assert.rejects(verifyPackageGate({ ...options, revision: "b".repeat(40) }), /Wrong source/u);
	await assert.rejects(verifyPackageGate({ ...options, target: "cargo" }), /Unexpected package target/u);
	for(const [change, reason] of [
		[r => { r.builds[0].builder.mode = "host"; }, /not isolated/u]
		, [r => { r.builds.pop(); }, /two independent builds/u]
		, [r => { r.builds[1].receiptSha256 = "0".repeat(64); }, /Build receipt differs/u]
		, [r => { r.builds[1].phpWasmInputs.identity = "0".repeat(64); }, /compiler inputs differ/u]
		, [r => { r.candidate.id = "0".repeat(64); }, /candidate changed/u]
	]){
		const record = JSON.parse(report), authorization = JSON.parse(auth);
		change(record);
		const next = canonicalJson(record);
		authorization.reportSha256 = sha256(next);
		authorization.builds = record.builds;
		authorization.candidate = record.candidate;
		await writeFile(gate.report, next);
		await writeFile(gate.authorization, canonicalJson(authorization));
		await assert.rejects(verifyPackageGate(options), reason);
	}
	await writeFile(gate.report, report);
	await assert.rejects(verifyPackageGate(options), /Authorization does not match/u);
	await writeFile(gate.authorization, auth);
	await writeFile(join(gate.release, "extra.txt"), "unrecorded");
	await assert.rejects(verifyPackageGate(options), /Release inventory changed/u);
});
