/**
 * Tests the explicit checked-JavaScript adoption boundary.
 *
 * @file
 */

import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { checkedInputFiles } from "../src/backends/javascript/checked-inputs.mjs";
import { relative, resolve } from "node:path";
import test from "node:test";

const root = resolve(".");

/**
 * Inventories owned JavaScript modules below one directory.
 *
 * @param {string} directory - Directory whose owned modules are inventoried.
 */
const visit = async directory => {
	const paths = [];
	for(const entry of await readdir(directory, { withFileTypes: true }))
	{
		const path = resolve(directory, entry.name);
		if(entry.isDirectory()) paths.push(...await visit(path));
		else if(entry.isFile() && entry.name.endsWith(".mjs")) paths.push(relative(root, path).replaceAll("\\", "/"));
	}
	return paths.sort();
};

test("every owned source module has one explicit typecheck disposition", async () => {
	const manifest = JSON.parse(await readFile(resolve(root, "config/checked-javascript.json"), "utf8"));
	const paths = [...manifest.checked, ...manifest.deferred.map(entry => entry.path)];
	assert.deepEqual(paths.toSorted(), await visit(resolve(root, "src")));
	assert.equal(new Set(paths).size, paths.length);
	assert.ok(manifest.checked.length >= 67, "Strict coverage regressed");
	assert.ok(manifest.deferred.filter(entry => entry.classification === "strict-migration-backlog").length <= 817);
	const boundaries = manifest.deferred.filter(entry => entry.classification === "generated-runtime-import-boundary");
	assert.deepEqual(boundaries.map(entry => entry.path).sort(), [
		"src/performance/lifecycle.mjs"
		, "src/performance/overhead.mjs"
		, "src/release/component-runtime.mjs"
	]);
	assert.ok(manifest.deferred.every(entry => new Set(["strict-migration-backlog", "generated-runtime-import-boundary"]).has(entry.classification)));
});

test("the required typecheck uses strict checkJs for exactly the adopted modules", async () => {
	const [manifest, config] = await Promise.all([
		readFile(resolve(root, "config/checked-javascript.json"), "utf8").then(JSON.parse)
		, readFile(resolve(root, "jsconfig.checked.json"), "utf8").then(JSON.parse)
	]);
	assert.equal(config.compilerOptions.checkJs, true);
	assert.equal(config.compilerOptions.strict, true);
	assert.deepEqual(config.include.toSorted(), manifest.checked.toSorted());
});

test("the default and CI quality gates cover the same core contract", async () => {
	const [packageDocument, workflow] = await Promise.all([
		readFile(resolve(root, "package.json"), "utf8").then(JSON.parse)
		, readFile(resolve(root, ".github/workflows/quality.yml"), "utf8")
	]);
	assert.equal(packageDocument.scripts.check, "npm run check:core");
	assert.match(packageDocument.scripts["check:core"], /env:check:core.*lint.*typecheck.*test:contracts/);
	assert.match(packageDocument.scripts["env:check:core"]
		, /inventory\.sh --profile core.*test-name-pattern=.*execution profile.*test-profiles\.test\.mjs/u);
	assert.match(workflow, /node-version: 22\.23\.5/);
	assert.match(workflow, /bootstrap-toolchains\.sh --wasm-tools-only/);
	assert.match(workflow, /npm ci --ignore-scripts/);
	for(const command of ["env:check:core", "lint", "typecheck"])
		assert.equal(workflow.match(new RegExp(`npm run ${command}`, "gu"))?.length, 1);
	assert.match(workflow
		, /run-test-profile\.sh contract \\\n\s+--shard "\$\{\{ matrix\.shard \}\}\/12"/u);
	assert.match(workflow
		, /contract:\n\s+name: Contract shard \$\{\{ matrix\.shard \}\}\/12\n\s+needs: \[static, type_surface\]/u);
	assert.match(workflow, /check-core-contract-shards\.mjs build\/core-shards/u);
	assert.match(workflow, /permissions:\n\s+contents: read/);
});

test("generated checked input capture uses bounded iterative traversal before runtime validation", async t => {
	const root = await mkdtemp(resolve(tmpdir(), "checked-inputs-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const fixture = {
		schemaVersion: 4, types: []
		, declarations: [{ name: "echo", id: "echo", parameters: [{ name: "x" }], source: { extensions: {} } }]
	};
	const source = checkedInputFiles(fixture)["checked.mjs"];
	await mkdir(resolve(root, "internal"));
	await writeFile(resolve(root, "index.mjs"), "export const echo = value => value;");
	await writeFile(resolve(root, "internal/runtime.mjs"), `export const runtime = {
		isIdentity: () => false,
		check(id, args) { if (args[0] === "blocked") throw new Error("runtime check"); }
	};`);
	await writeFile(resolve(root, "checked.mjs"), source);
	const { echo } = await import(pathToFileURL(resolve(root, "checked.mjs")).href);
	let nested = { end: 1 };
	for(let depth = 1; depth < 1024; depth++) nested = [nested];
	const token = echo.create(nested);
	let copy = echo(token);
	for(let depth = 1; depth < 1024; depth++) copy = copy[0];
	assert.equal(copy.end, 1);
	assert.throws(() => echo.create([nested]), /copy limits/u);
	const cyclic = [];
	cyclic.push(cyclic);
	assert.throws(() => echo.create(cyclic), /Cyclic/u);
	const bytes = new Uint8Array(8388609);
	assert.throws(() => echo.create([bytes, bytes]), /copy limits/u);
	assert.throws(() => echo.create(Array(262144)), /copy limits/u);
	const hostile = Object.defineProperty({}, "bad", { get: () => assert.fail("accessor ran") });
	assert.throws(() => echo.create(hostile), /data fields/u);
	assert.throws(() => echo.create("blocked"), /runtime check/u);
	const value = { x: 3 };
	const repeated = echo.create([value, value]);
	value.x = 4;
	const [left, right] = echo(repeated);
	assert.equal(left.x, 3);
	assert.notEqual(left, right);
});
