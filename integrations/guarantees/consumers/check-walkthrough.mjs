/** @file Replay the interval walkthrough against both installed npm clients. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import test from "node:test";
import ts from "typescript";
import { sha256 } from "../../../src/capsule/node.mjs";

const guide = readFileSync("docs/concepts/auditable-claims.md", "utf8")
	.split("## Inspect an installed function\n")[1].split("\n## ")[0];
const [tooltip, outcome] = Array.from(guide.matchAll(/^```text\n([\s\S]*?)\n```$/gmu), m => m[1]);
const example = guide.split("### Try both calls\n")[1].split("```js\n")[1].split("```")[0];
const root = resolve(process.argv[2]);
const show = ts.displayPartsToString;

/**
 * Ask TypeScript about the ordinary width call in the guide itself.
 *
 * @param cwd - Directory containing the installed packages.
 */
function hover(cwd)
{
	const file = join(cwd, "measure.mts");
	const service = ts.createLanguageService({
		...ts.sys
		, useCaseSensitiveFileNames: () => ts.sys.useCaseSensitiveFileNames
		, getCompilationSettings: () => ({
			module: ts.ModuleKind.NodeNext
			, target: ts.ScriptTarget.ES2022
			, strict: true
			, types: []
		})
		, getScriptFileNames: () => [file]
		, getScriptVersion: () => "1"
		, getScriptSnapshot: path => {
			const source = path === file ? example : ts.sys.readFile(path);
			return source === undefined ? undefined : ts.ScriptSnapshot.fromString(source);
		}
		, getCurrentDirectory: () => cwd
		, getDefaultLibFileName: ts.getDefaultLibFilePath
	});
	try
	{
		const info = service.getQuickInfoAtPosition(file, example.indexOf("width({"));
		return show(info.displayParts) + "\n" + show(info.documentation).split("\n")[0];
	}
	finally
	{ service.dispose(); }
}

const timings = JSON.parse(readFileSync(new URL("benchmark/measurements.json", import.meta.url)));
const recorded = timings.routes.find(r => r.route === "ordinary").receipts.intervals;
assert.ok(outcome.includes(recorded));

for(const route of ["ordinary", "reviewed"])
{
	const dir = join(root, route, "intervals");
	const cwd = join(dir, "client");
	const receipt = join(dir, "handoff/package-set-receipt.json");
	const args = [
		"scripts/lean-bridge.mjs", "inspect"
		, "--package", join(cwd, "node_modules/intervals")
		, "--symbol", "width"
	];
	test(route + ": editor and offline inspection", () => {
		assert.equal(hover(cwd), route === "ordinary" ? tooltip : tooltip.replace("(value:", "(interval:"));
		const bare = execFileSync(process.execPath, args, { encoding: "utf8" });
		assert.ok(bare.includes("Package metadata only. No receipt checked."));
		for(const name of ["ordered", "accepts", "keeps", "distance"])
			assert.ok(bare.includes("Intervals." + name), name);
		const checked = execFileSync(process.execPath, [...args, "--receipt", receipt], { encoding: "utf8" });
		assert.ok(checked.trimEnd().endsWith(outcome.replace(recorded, sha256(readFileSync(receipt)))));
	});
	test(route + ": equal, reversed, and saved intervals", () => {
		const output = execFileSync(process.execPath, ["--input-type=module"], { input: example, cwd, encoding: "utf8" });
		assert.equal(output, "0n\ninterval.reversed hi\n7n\n");
	});
}
