/**
 * Recompile the positive fixture with an extra equivalent alias, reversed
 * import order and reversed declaration traversal. This altered run is a
 * test input and cannot serve as release evidence.
 *
 * @file
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { encode } from "./contract.mjs";
import { ordinaryModel } from "./ordinary.mjs";

const from = resolve(process.argv[2]), work = resolve(process.argv[3]);
mkdirSync(work);
const read = name => readFileSync(join(from, name), "utf8");
const run = (...args) => execFileSync("lean", args, {
	cwd: work
	, encoding: "utf8"
	, env: { ...process.env, LEAN_PATH: work, LEAN_SRC_PATH: work }
	, timeout: 90000, maxBuffer: 8 << 20
});
copyFileSync(join(from, "Portable.olean"), join(work, "Portable.olean"));
copyFileSync(join(from, "Cases.lean"), join(work, "Cases.lean"));
writeFileSync(join(work, "Corpus.lean"), read("Corpus.lean") + "\nabbrev Probe.AlsoChain := Probe.Chain Nat\n");
const extract = read("Extract.lean")
	.replace("import Lean\nimport Cases", "import Cases\nimport Lean")
	.replace("#[``Probe.A,", "#[``Probe.AlsoChain, ``Probe.A,")
	.replace("declarations.mapM", "declarations.reverse.mapM");
assert.ok(extract.startsWith("import Cases\nimport Lean") && extract.includes("``Probe.AlsoChain"));
writeFileSync(join(work, "Extract.lean"), extract);
for(const mod of ["Corpus", "Cases"])
	assert.equal(run("-o", mod + ".olean", mod + ".lean"), "");
const original = JSON.parse(read("compiler.json"));
const permuted = JSON.parse(run("Extract.lean"));
assert.deepEqual(permuted.declarations.map(r => r.path), original.declarations.map(r => r.path).reverse());
assert.ok(encode(ordinaryModel(original)) === encode(ordinaryModel(permuted)));
console.log("Reordered imports, reversed traversal and an extra Lean alias leave canonical bytes unchanged");
