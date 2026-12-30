/**
 * Build the reviewed YAML views package. Run it from the root of an engine
 * tree with the build environment set, as `run.sh build` does. The three
 * arguments are the Lean source directory, a work directory to create
 * things in, and the directory that holds this file.
 *
 * It checks every Lean source file against the recorded digests, stages a
 * project that keeps its export decisions in the reviewed contract, and runs
 * the canonical build. The build elaborates the Lean sources afresh and
 * refuses the contract on any difference. The results are then checked and
 * copied to a handoff directory.
 *
 * Two optional comparisons use the ordinary route as a control. Set
 * ORDINARY_CONFIGURATION to the ordinary export configuration, and ORDINARY
 * to the ordinary package archive.
 *
 * @file
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { review } from "./review.mjs";

const [sourceRoot, workRoot, here] = process.argv.slice(2).map(path => resolve(path));
const engine = process.cwd();
const load = path => import(pathToFileURL(join(engine, path)).href);
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const read = path => readFileSync(path);
const json = path => JSON.parse(read(path));

// The Lean sources are the ordinary fixture's, file for file.
const pinned = new Map(read(join(here, "sources.sha256")).toString().trim().split("\n").map(line => {
	const [sha, name] = line.split("  ");
	return [name, sha];
}));
const walk = (root, base = root) => readdirSync(root).flatMap(name => {
	const path = join(root, name);
	return statSync(path).isDirectory() ? walk(path, base) : [relative(base, path)];
});
const configuration = "lean-bridge.exports.json";
const sources = walk(sourceRoot).filter(name => name !== configuration).sort();
assert.deepEqual(sources, [...pinned.keys()].sort());
for(const name of sources) assert.equal(digest(read(join(sourceRoot, name))), pinned.get(name), name);

// Stage the project. A reviewed project names only its modules and targets.
const project = join(workRoot, "project"), release = join(workRoot, "release");
mkdirSync(project);
for(const name of sources) cpSync(join(sourceRoot, name), join(project, name), { recursive: true });
const contract = read(join(here, "reviewed.binding-ir.json"));
assert.equal(contract.toString(), JSON.stringify(review, null, 2) + "\n");
writeFileSync(join(project, "reviewed.binding-ir.json"), contract);
cpSync(join(here, configuration), join(project, configuration));

// The review selects what the ordinary route selects in its configuration.
const sorted = values => values.toSorted();
if(process.env.ORDINARY_CONFIGURATION)
{
	const ordinary = json(process.env.ORDINARY_CONFIGURATION);
	assert.deepEqual(sorted(review.declarations.map(item => item.source.declaration)), sorted(ordinary.exports));
	assert.deepEqual(review.types.filter(type => type.kind === "resource").map(type => type.source.declaration), ordinary.resources);
	assert.deepEqual(review.aggregatePolicy, ordinary.ownedAggregates);
	assert.deepEqual(json(join(here, configuration)).targets, ordinary.targets);
	assert.deepEqual(json(join(here, configuration)).modules, ordinary.modules);
}

const { buildCanonicalProject } = await load("src/build/canonical-build.mjs");
const started = Date.now();
const result = await buildCanonicalProject({
	projectRoot: project
	, outputRoot: release
	, targets: ["npm"]
	, environment: process.env
	, onProgress: progress => console.log(progress.message)
});
const seconds = Math.round((Date.now() - started) / 1000);

// The receipt and every archive it names must verify.
const { verifyPackageSetReceipt } = await load("src/release/package-set-receipt.mjs");
const receiptPath = join(release, "package-set-receipt.json");
await verifyPackageSetReceipt({ receiptPath });
const receipt = json(receiptPath);
const archives = Object.fromEntries(receipt.packages.map(item => {
	const [artifact] = item.artifacts;
	assert.equal(digest(read(join(release, artifact.path))), artifact.sha256);
	return [item.name, { path: artifact.path, bytes: artifact.bytes, sha256: artifact.sha256, role: item.role }];
}));

// The packaged contract is the compiler's own projection carrying this
// review's names and descriptions, and nothing else of the review.
const { reviewedContractDifference } = await load("src/analyze/reviewed-source.mjs");
const component = join(release, archives["@lean-bridge/yaml-views"].path);
const unpack = archive => name => execFileSync("tar", ["-xzOf", archive, `package/${name}`], { maxBuffer: 1 << 28 });
const packed = unpack(component);
const built = JSON.parse(packed("metadata/compiler/binding-ir.json"));
const ordered = document => ({ ...document
	, declarations: document.declarations.map(item => ({ ...item, effects: item.effects.toSorted() })) });
assert.equal(reviewedContractDifference(ordered(review), ordered(built)), null);
const byId = rows => new Map(rows.map(row => [row.id, row]));
const authored = byId(review.declarations);
for(const item of built.declarations)
{
	const mine = authored.get(item.id);
	assert.deepEqual(item.parameters.map(value => value.name), mine.parameters.map(value => value.name));
	assert.deepEqual(item.documentation, mine.documentation);
}
assert.ok(built.producers.every(item => item.id !== review.producers[0].id));
const elaboration = built.producers.map(item => item.extensions["lean-lang.org/elaboration-sha256"]).filter(Boolean);
assert.equal(elaboration.length, 1);

const manifest = JSON.parse(packed("package.json"));
const record = {
	route: "reviewed"
	, backend: result.backend
	, component: receipt.component
	, profiles: receipt.profiles
	, sourceTreeSha256: receipt.source.treeSha256
	, reviewedContractSha256: digest(contract)
	, configurationSha256: digest(read(join(here, configuration)))
	, elaborationSha256: elaboration[0]
	, componentIdentitySha256: manifest.leanBridge.componentIdentitySha256
	, packagedContractSha256: digest(packed("metadata/compiler/binding-ir.json"))
	, componentWasmSha256: digest(packed("internal/component.so.wasm"))
	, receiptSha256: digest(read(receiptPath))
	, archives
};
// Against the ordinary package: one contract, one compiled component, and
// two different packages, because the annotations differ.
if(process.env.ORDINARY)
{
	const other = unpack(resolve(process.env.ORDINARY));
	const ordinary = JSON.parse(other("metadata/compiler/binding-ir.json"));
	assert.equal(reviewedContractDifference(ordered(ordinary), ordered(built)), null);
	record.ordinary = {
		archiveSha256: digest(read(resolve(process.env.ORDINARY)))
		, packagedContractSha256: digest(other("metadata/compiler/binding-ir.json"))
		, componentWasmSha256: digest(other("internal/component.so.wasm"))
		, componentIdentitySha256: JSON.parse(other("package.json")).leanBridge.componentIdentitySha256
	};
	assert.notEqual(record.ordinary.archiveSha256, archives["@lean-bridge/yaml-views"].sha256);
	assert.notEqual(record.ordinary.packagedContractSha256, record.packagedContractSha256);
	// Generated names carry a digest of the contract, and the two contracts
	// differ in their annotations. Mask the digests and count what is left.
	const mask = bytes => bytes.toString("latin1").replace(/[0-9a-f]{16,}/gu, "<digest>");
	const generated = [
		"generated.lean", "component.h", "owned/carriers.h"
		, "owned/owned-js-layout.h", "owned/owned-values-codec.h"
		, "owned/owned-values.h", "owned/callbacks.c", "owned/component.c"
	].map(name => `metadata/compiler/${name}`);
	const remaining = {};
	for(const name of generated)
	{
		const mine = mask(packed(name)).split("\n"), theirs = mask(other(name)).split("\n");
		assert.equal(mine.length, theirs.length, name);
		const lines = mine.filter((line, index) => line !== theirs[index]).length;
		if(lines) remaining[name] = lines;
	}
	const mine = packed("internal/component.so.wasm"), theirs = other("internal/component.so.wasm");
	assert.equal(mine.length, theirs.length);
	const hex = byte => (byte >= 48 && byte <= 57) || (byte >= 97 && byte <= 102);
	let differing = 0, digits = 0;
	for(let index = 0; index < mine.length; index++)
	{
		if(mine[index] === theirs[index]) continue;
		differing++;
		if(hex(mine[index]) && hex(theirs[index])) digits++;
	}
	record.ordinary.generatedSources = { compared: generated.length, linesLeftAfterMaskingDigests: remaining };
	record.ordinary.componentWasm = { bytes: mine.length, differingBytes: differing, ofWhichHexDigits: digits };
}
writeFileSync(join(workRoot, "build.json"), JSON.stringify(record, null, 2) + "\n");

// Hand off the built files beside the inputs that produced them.
const handoff = join(workRoot, "handoff");
mkdirSync(join(handoff, "packages/npm"), { recursive: true });
mkdirSync(join(handoff, "review"));
for(const item of Object.values(archives)) cpSync(join(release, item.path), join(handoff, item.path));
for(const name of ["package-set-receipt.json", "package-set-receipt.json.sha256", "builder-identity.json"])
	cpSync(join(release, name), join(handoff, name));
for(const name of ["reviewed.binding-ir.json", configuration, "review.mjs", "sources.sha256"])
	cpSync(join(here, name), join(handoff, "review", name));
cpSync(join(workRoot, "build.json"), join(handoff, "build.json"));
console.log(`Built the reviewed YAML views package in ${seconds} s`);
console.log(JSON.stringify(record.archives));
