/** @file Verify recursive C++ names, public examples, and ownership with a relocated SDK. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { generateCopiedGraphPackage } from "../../../src/backends/c/graph-package.mjs";
import { exerciseSdk } from "./c-sdk.mjs";

const file = path => readFile(new URL("../../../" + path, import.meta.url), "utf8");
const client = await file("tests/fixtures/structured-types/recursive-installed.cpp");
const guide = await file("docs/consume/cpp.md");
const snippet = guide.split("## Recursive copied values\n")[1].split("```cpp\n")[1].split("```")[0];
const reports = [];
for(const route of process.argv[3] ? [process.argv[3]] : ["ordinary", "reviewed"])
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	const release = resolve(process.argv[2], route, "recursive/release");
	const libraries = ["librecursive.so"];
	reports.push(await exerciseSdk(release, "recursive", libraries, async ({ sdk, ir, manifest, pkg, result, build, reject }) => {
		const header = await readFile(join(sdk, "include/recursive.hpp"), "utf8");
		const tree = ir.declarations.find(fn => fn.name === "tree");
		const parameter = route === "ordinary" ? "value" : "value0";
		assert.deepEqual(tree.source.extensions["lean-lang.org/parameter-names"], [parameter]);
		assert.equal(ir.declarations.length, 18);
		assert.equal(header.split("@param ").length - 1, ir.declarations.reduce((n, d) => n + d.parameters.length, 0));
		assert.equal(header.split("@throws Error for an invalid value").length - 1, 18);
		const generated = generateCopiedGraphPackage(ir, ["cpp"]);
		assert.equal(sha256(header), sha256(generated.files["include/recursive.hpp"]));
		assert.ok(header.includes("tree(const Tree& " + parameter + ")"));
		assert.ok(header.includes("@return An independent copy of the result."));
		assert.equal(await build("guide", snippet), "");
		const output = await build("values", client);
		assert.match(output, /^recursive-installed-ok:\d+$/u);
		assert.ok(Number(output.split(":")[1]) > 100);
		await reject(`#include <recursive.hpp>
namespace api = lean_bridge::recursive;
void bad(const api::Spine& spine) { (void)api::tree(spine); }
`, /invalid initialization|cannot bind/u);
		return {
			route, parameter, receiptSha256: result.receiptSha256
			, archives: pkg.artifacts, bindingIrSha256: manifest.bindingIrSha256
			, headerSha256: sha256(header), clientSha256: sha256(client)
			, guideExampleSha256: sha256(snippet), output
		};
	}, "cpp"));
}
console.log(JSON.stringify(reports, null, 2));
