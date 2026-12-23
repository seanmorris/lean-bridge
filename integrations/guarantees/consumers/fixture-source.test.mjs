/** @file The generated npm fixture must survive a pair of independent clean checkouts. */
import assert from "node:assert/strict";
import { cp, mkdtemp, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { prepareCleanComponentSources } from "../../../src/release/component-reproducibility-gate.mjs";
import { withFixtureSource } from "./fixture-source.mjs";
import { intervalReview } from "./interval-review.mjs";

test("isolated native and Wasm builds use the same four reviewed snapshot claims", async () => {
	const snapshot = await readFile(new URL("intervals.binding-ir.json", import.meta.url), "utf8");
	for(const backend of [undefined, "auto", "docker", "nix"])
		for(const native of [false, true]) assert.equal(await intervalReview(native, backend), snapshot);
	const host = JSON.parse(await intervalReview(true, "host"));
	const claims = ir => ir.declarations[0].source.extensions["lean-lang.org/claim-selection"];
	const expected = JSON.parse(snapshot);
	assert.equal(claims(host).length, 4);
	for(const [index, claim] of claims(host).entries())
	{
		const pin = claims(expected)[index].evidenceSha256;
		assert.match(claim.evidenceSha256, /^[a-f0-9]{64}$/u);
		assert.notEqual(claim.evidenceSha256, pin);
		claim.evidenceSha256 = pin;
	}
	assert.deepEqual(host, expected);
});

const setup = async t => {
	const root = await mkdtemp(join(tmpdir(), "fixture-check-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const projectRoot = join(root, "inputs");
	await cp(new URL("../intervals/", import.meta.url), projectRoot, { recursive: true });
	return { root, options: { projectRoot, revision: "a".repeat(40), route: "ordinary", name: "intervals", target: "npm" } };
};

test("the release gate clones the exact fixture twice and removes the temporary repository", async t => {
	const { root, options } = await setup(t);
	let temp;
	await withFixtureSource(options, async (projectRoot, identity) => {
		temp = projectRoot;
		const { roots, source } = await prepareCleanComponentSources({ projectRoot, scratchRoot: root });
		assert.deepEqual(source, identity);
		assert.equal(roots.length, 2);
		const file = dir => join(dir, "Intervals.lean");
		const expected = await readFile(file(options.projectRoot));
		for(const path of roots) assert.deepEqual(await readFile(file(path)), expected);
		await writeFile(file(roots[0]), "-- changed checkout");
		assert.deepEqual(await readFile(file(roots[1])), expected);
	});
	await assert.rejects(readdir(temp), { code: "ENOENT" });
	assert.ok(!(await readdir(options.projectRoot)).includes(".git"));
});

test("the same bytes have the same identity only for the same revision and fixture", async t => {
	const { options } = await setup(t);
	const identity = changes => withFixtureSource({ ...options, ...changes }, (_, source) => source);
	const initial = await identity();
	assert.deepEqual(await identity(), initial);
	for(const change of [{ revision: "b".repeat(40) }, { route: "reviewed" }, { name: "borrow" }, { target: "cargo" }])
	{
		const next = await identity(change);
		assert.equal(next.tree, initial.tree);
		assert.notEqual(next.revision, initial.revision);
	}
	await writeFile(join(options.projectRoot, "Intervals.lean"), "-- changed fixture");
	assert.notEqual((await identity()).tree, initial.tree);
});

test("a failed build leaves no temporary repo and a linked input never reaches the build", async t => {
	const { options } = await setup(t);
	let temp;
	await assert.rejects(withFixtureSource(options, source => {
		temp = source;
		throw new Error("compiler stopped");
	}), /compiler stopped/u);
	await assert.rejects(readdir(temp), { code: "ENOENT" });
	await symlink("Intervals.lean", join(options.projectRoot, "Extra.lean"));
	await assert.rejects(withFixtureSource(options, assert.fail), /Unexpected fixture input/u);
});
