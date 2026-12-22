/** @file Verify recursive C names, public examples, and ownership with a relocated SDK. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { generateCopiedGraphPackage } from "../../../src/backends/c/graph-package.mjs";
import { exerciseSdk } from "./c-sdk.mjs";

const file = path => readFile(new URL("../../../" + path, import.meta.url), "utf8");
const client = await file("tests/fixtures/structured-types/recursive-installed.c");
const guide = await file("docs/consume/c.md");
const snippet = guide.split("## Recursive copied values\n")[1].split("```c\n")[1].split("```")[0];
const reports = [];
for(const route of process.argv[3] ? [process.argv[3]] : ["ordinary", "reviewed"])
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	const release = resolve(process.argv[2], route, "recursive/release");
	const libraries = ["librecursive.so", "librecursive_gmp.so"];
	reports.push(await exerciseSdk(release, "recursive", libraries, async ({ sdk, ir, manifest, pkg, result, build, reject }) => {
		const header = await readFile(join(sdk, "include/recursive.h"), "utf8");
		const tree = ir.declarations.find(fn => fn.name === "tree");
		const parameter = route === "ordinary" ? "value" : "value0";
		assert.deepEqual(tree.source.extensions["lean-lang.org/parameter-names"], [parameter]);
		assert.equal(ir.declarations.length, 18);
		assert.equal(header.split("Inputs are borrowed until the call returns.").length - 1, 17);
		assert.equal(header.split("A failed call leaves the output unchanged.").length - 1, 18);
		const generated = generateCopiedGraphPackage(ir, ["c"]);
		assert.equal(sha256(header), sha256(generated.files["gmp/include/recursive.h"]));
		assert.ok(header.includes("recursive_tree(recursive_gmp_tree_t const * " + parameter + ","));
		assert.ok(header.includes("Initialize the output before calling. Clear it after its last use."));
		assert.equal(await build("guide", snippet), "");
		const output = await build("values", client);
		assert.match(output, /^recursive-installed-ok:\d+$/u);
		assert.ok(Number(output.split(":")[1]) > 100);
		await reject(`#include <recursive.h>
void bad(recursive_spine_t *input, recursive_tree_t *out) {
    (void)recursive_tree(input, out, NULL);
}
`);
		return {
			route, parameter, receiptSha256: result.receiptSha256
			, archives: pkg.artifacts, bindingIrSha256: manifest.bindingIrSha256
			, headerSha256: sha256(header), clientSha256: sha256(client)
			, guideExampleSha256: sha256(snippet), output
		};
	}));
}
console.log(JSON.stringify(reports, null, 2));
