/** @file Run only installed public entry points. Report failures across the whole matrix. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFile, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";

const root = resolve(process.argv[2]);
const report = JSON.parse(await readFile(join(root, "install.json"), "utf8"));
const failures = [];
const expected = ["intervals", "callbacksubtypes", "@owned/borrow", "@owned/transfer"];
assert.deepEqual(report.evidence.map(item => [item.route, item.coordinate]),
	["ordinary", "reviewed"].flatMap(route => expected.map(name => [route, name])));
for(const item of report.evidence)
{
	const { route, coordinate } = item, name = coordinate.split("/").at(-1);
	const cwd = join(root, route, name, "client"), installed = join(cwd, "node_modules", coordinate);
	try
	{
		const file = path => readFile(join(installed, path), "utf8");
		const manifest = JSON.parse(await file("package.json"));
		assert.equal(manifest.name, coordinate);
		assert.equal(manifest.version, item.version);
		assert.equal(sha256(await file("checked.d.ts")), item.checkedSha256);
		const bindings = coordinate.startsWith("@owned/") ? "metadata/compiler/binding-ir.json" : "metadata/binding-ir.json";
		const ir = JSON.parse(await file(bindings));
		const declarations = await file("checked.d.ts");
		if(name === "intervals")
		{
			const parameter = route === "reviewed" ? "interval" : "value";
			const extension = ir.declarations.find(fn => fn.name === "width").source.extensions;
			assert.deepEqual(extension["lean-lang.org/parameter-names"], [parameter]);
			const claims = extension["lean-lang.org/checked-claims"];
			assert.deepEqual(claims.map(c => c.subject), ["Intervals.make", "Intervals.make", "Intervals.make", "Intervals.width"]);
			item.claims = claims.map(c => c.evidenceSha256);
			for(const text of [declarations, await file("index.d.ts"), await file("index.mjs")])
			{
				assert.ok(text.includes("@param " + parameter + " "));
				assert.ok(text.includes("each item in the inner arrays of rows must be accepted by Intervals.make"));
				for(const theorem of ["ordered", "accepts", "keeps"])
					assert.ok(text.includes("Building " + parameter + " with Intervals.make — Intervals." + theorem));
				assert.ok(text.includes("Calling width — Intervals.distance"));
			}
		}
		if(name === "borrow") assert.match(declarations, /Borrowed from .*; expires with its owner/);
		if(name === "transfer") assert.match(declarations, /Transfers ownership at handoff/);
		await copyFile(new URL(name + ".mjs", import.meta.url), join(cwd, "check.mjs"));
		execFileSync(process.execPath, ["check.mjs"], { cwd, env: {}, timeout: 30000, stdio: "inherit" });
		item.bindingIrSha256 = manifest.leanBridge.bindingIrSha256;
		item.checkSha256 = sha256(await readFile(join(cwd, "check.mjs")));
		console.log("Passed", route, coordinate);
	}
	catch(error)
	{
		console.error(route, coordinate, error);
		failures.push(route + "/" + coordinate);
	}
}
assert.deepEqual(failures, []);
await writeFile(join(root, "node-javascript.json"), JSON.stringify({ node: process.version, ...report }, null, 2) + "\n");
