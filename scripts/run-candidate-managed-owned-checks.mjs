/** @file Produce and compare two source-free, installed checked-record trials for one exact managed target. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {existsSync} from "node:fs";
import {cp, copyFile, mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {isAbsolute, join, relative, resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson, sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {verifyManagedCandidateRoutes} from "./lib/owned-candidate-replay.mjs";
import {managedOwnerRoots} from "./lib/repaired-managed-owner-builds.mjs";

const args=process.argv.slice(2),repair=args[0]==="--repair";if(repair)args.shift();
const product=repair?"f3376a057d6bef9e0a88ea157d7e21c4245dfcf9":corpusCandidate;
const [checkout, group, destination, ...extra] = args;
const counts = {dotnet: {dotnet: 190}, jvm: {java: 181, kotlin: 177}, php: {"php-native": 180}};
assert.ok(checkout && !extra.length && (group === "--preflight" ? !destination : Object.hasOwn(counts, group) && destination));
const cwd = await realpath(checkout), load = path => import(pathToFileURL(join(cwd, path)).href);
const git = (...args) => execFileSync("git", args, {cwd});
const clean = () => {
	assert.equal(git("rev-parse", "HEAD").toString().trim(), product);
	assert.equal(git("status", "--porcelain", "--untracked-files=no").length, 0);
};
clean();
const {ownedCheckedRecordHostedLanes: lanes, ownedCheckedRecordHostedRoutes: routes}
	= await load("tests/helpers/owned-checked-record-hosted-contracts.mjs");
const {replayOwnedCheckedRecordHostedOutput: replay} = await load("tests/helpers/owned-checked-record-hosted-output.mjs");
const {ownedCheckedRecordManagedSelection: select} = await load("tests/helpers/owned-checked-record-managed-fixture.mjs");
const {validateExportConfiguration} = await load("src/analyze/export-configuration.mjs");
const {inspectLeanProject} = await load("src/analyze/lean-project.mjs");
const {ownedCheckedRecordFixture} = await load("tests/helpers/owned-checked-record-fixture.mjs");
const selections = {};
for(const family of Object.keys(counts)) for(const route of routes)
{
	const s = select(route, family);
	validateExportConfiguration(s.configuration);
	assert.deepEqual(s.specification.profiles, Object.keys(counts[family]));
	const declared = s.reviewedIr.declarations.map(d => d.source.declaration);
	assert.equal(declared.length, s.resultOnly ? 3 : 15);
	if(s.authorRoute === "ordinary") assert.deepEqual(s.configuration.exports, declared);
	else assert.equal(s.configuration.exports, undefined, "Reviewed authors supply their own IR file");
	const scratch = await mkdtemp(join(tmpdir(), "check-owned-author-"));
	try
	{
		const author = join(scratch, "author");
		await cp(join(cwd, ownedCheckedRecordFixture), author, {recursive: true});
		const src = sha256(await readFile(join(author, "OwnedCheckedRecords.lean")));
		assert.equal(src, "65226b9f8cafb1ff9e5c54dd680efc2939158fd9c4be1da2aaf8c069c1e1eb89");
		await writeFile(join(author, "lean-bridge.exports.json"), canonicalJson(s.configuration), {flag: "wx"});
		if(s.authorRoute === "reviewed") await writeFile(join(author, "api.binding-ir.json"), canonicalJson(s.reviewedIr), {flag: "wx"});
		selections[family + "/" + route] = {
			src, tree: (await inspectLeanProject(author)).sourceTreeSha256

			, config: sha256(canonicalJson(s.configuration))
			, ir: sha256(canonicalJson(s.reviewedIr))};
	} finally
	{
		await rm(scratch, {recursive: true});
	}
}
assert.equal(new Set(Object.values(selections).map(s => s.tree)).size, 12);
if(repair)
{
	assert.equal(sha256(canonicalJson(selections)),"e0cf06abc7d907125ded3089a619e4fa1d236c4134cf6ec3259b0787a66a37d6");
	assert.equal(sha256(git("show",product+":tests/owned-checked-record-managed-packaging.test.mjs")),"d184aa64fe255c318078e6f25f81c63e17051b250230bff11a6bf3ea0882ab09");
}
if(group === "--preflight")
{
	console.log("Verified the pinned candidate, 12 author selections and four installed caller profiles.");
	process.exit(0);
}
assert.equal(process.env.GITHUB_ACTIONS, "true", "Full builds run only on a hosted verifier");
const verifier = process.env.GITHUB_SHA;
assert.match(verifier, /^[a-f0-9]{40}$/u);
const out = resolve(destination), rel = relative(cwd, out);
assert.ok(!isAbsolute(rel) && rel.startsWith("../"), "Do not overwrite producer or candidate paths");
await mkdir(out);
const lane = lanes[group], meta = join(out, "metadata");
await mkdir(meta);
const packs = join(cwd, "build", lane.packaging), snapshots = [],captures=[];
const json = async p => JSON.parse(await readFile(p));
for(const pass of ["first", "second"])
{
	assert.ok(!existsSync(packs), "Candidate test output must not pre-exist the fresh build");
	// Keep renames on the checkout volume; runner /tmp can be a different mount.
	const scratch = await mkdtemp(join(out, "managed-checked-" + group + "-" + pass + "-"));
	const work = join(scratch, "work"), home = join(scratch, "home");
	await mkdir(home); await mkdir(work);
	const folder = join(meta, pass), tree = join(scratch, "original"), ci = join(tree, lane.ci);
	await mkdir(folder); await mkdir(ci, {recursive: true});
	await copyFile(join(cwd, "build", "owned-toolchain.log"), join(ci, "toolchain.log"));
	const env = {...process.env
		, HOME: home, TMPDIR: work, XDG_CACHE_HOME: join(home, "cache")
		, DOTNET_CLI_HOME: home
		, NUGET_PACKAGES: join(home, "nuget")
		, GIT_CONFIG_NOSYSTEM: "1"
		, LEAN_BRIDGE_OWNED_CHECKED_RECORD_MANAGED_GROUPS: group
		, LEAN_BRIDGE_OWNED_CHECKED_RECORD_MANAGED_TEST: "1"};
	delete env.LEAN_BRIDGE_OWNED_CHECKED_RECORD_MANAGED_ROUTES;
	const obs=join(scratch,"observed-builds"),preload=[];
	if(repair)
	{
		await mkdir(obs);env.LEAN_BRIDGE_MANAGED_OWNER_BUILDS=obs;preload.push("--import",new URL("./observe-managed-owner-build.mjs",import.meta.url).href);
	}
	console.log(group + "/" + pass + ": starting four independently installed package trials");
	let tap;
	try
	{
		tap = execFileSync(process.execPath, [...preload,"--test", "--test-reporter=tap", "--test-concurrency=1", lane.test],
			{cwd, env, maxBuffer: 12 << 20, timeout: 95 * 60_000});
	} catch(e)
	{
		console.error(String(e.stdout ?? "").slice(-8000)); throw e;
	}
	await writeFile(join(ci, "acceptance.log"), tap, {flag: "wx"});
	const root = join(tree, lane.packaging);
	await rename(packs, root);
	const observed = await replay(group, tree, product, p => git("show", product + ":" + p));
	await verifyManagedCandidateRoutes(group, root, lane.report, observed.routes);
	assert.deepEqual(observed.routes.map(r => r.route), routes);
	const cases = [];
	for(const row of observed.routes)
	{
		const requireCounts = Object.fromEntries(Object.entries(counts[group]).map(([k,n]) => [k, row.route.endsWith("-full") ? n : 4]));
		assert.deepEqual(row.checks, requireCounts);
		const handoff = join(root, row.path), file = join(handoff, "package-set-receipt.json");
		const receipt = await json(file);
		assert.equal(sha256(canonicalJson(receipt)), row.receiptSha256);
		assert.equal(receipt.source.treeSha256, selections[group + "/" + row.route].tree);
		cases.push({route: row.route, checks: row.checks, receipt: row.receiptSha256
			, tree: receipt.source.treeSha256
			, packages: receipt.packages
			, selection: selections[group + "/" + row.route]});
		await copyFile(file, join(folder, row.route + "-receipt.json"));
		if(pass === "first") await rename(handoff, join(out, row.route));
	}
	assert.equal(new Set(cases.map(c => c.receipt)).size, 4);
	assert.equal(new Set(cases.map(c => c.tree)).size, 4);
	if(repair)
	{
		const b={};for(const file of (await readdir(obs)).sort())
		{const v=await json(join(obs,file));assert.equal(file,v.tree+".json");b[v.tree]=v;}
		captures.push(b);console.log(group+"/"+pass+" observed actual cache-off builds "+sha256(canonicalJson(b)));
	}
	if(pass === "second") assert.deepEqual(cases, snapshots[0], "Clean installs or actual archive digests differ");
	snapshots.push(cases);
	await copyFile(join(root, lane.report), join(folder, "packages.json"));
	await copyFile(join(ci, "toolchain.log"), join(folder, "toolchain.log"));
	await writeFile(join(folder, "run.tap"), tap, {flag: "wx"});
	await writeFile(join(folder, "replay.json"), canonicalJson(observed), {flag: "wx"});
	console.log(group + "/" + pass + " verified " + sha256(canonicalJson(cases)));
	await rm(scratch, {recursive: true});
}
clean();
if(repair)managedOwnerRoots(group,snapshots,captures);
const result = {schemaVersion: 1, candidate: product, verifier, group, builds: snapshots,...repair?{captures}:{}};
await writeFile(join(meta, "comparison.json"), canonicalJson(result), {flag: "wx"});
console.log("Verified two fresh managed checked-record trials: " + sha256(canonicalJson(result)));
