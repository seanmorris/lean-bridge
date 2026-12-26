/** @file Author-side pilot. Print the map only after checking the source, proof, archives, and installed bytes. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { gunzipSync } from "node:zlib";
import { createDeterministicTarGzFromFiles } from "../../src/release/deterministic-archive.mjs";
import { readVerifiedPackageSetReceipt } from "../../src/release/package-set-receipt.mjs";
import { component, digest, packages, snapshot } from "./installed.mjs";

const [modules, receiptPath] = process.argv.slice(2);
const demo = resolve("demos/lean-discount");
const read = path => readFileSync(resolve(demo, path));
const { receipt, result } = await readVerifiedPackageSetReceipt({ receiptPath });
assert.equal(result.receiptSha256, JSON.parse(read("installed.json")).builds[0].receiptSha256);
assert.deepEqual(receipt.packages.map(p => p.name).sort(), [...packages].sort());
const artifacts = {};
let files;
for(const pkg of receipt.packages)
{
	const installed = snapshot(modules, pkg.name);
	const archive = createDeterministicTarGzFromFiles({
		sourceDateEpoch: 1
		, files: [...installed.files].map(([path, bytes]) => ({ path: "package/" + path, bytes, mode: 0o644 }))
	});
	assert.equal(pkg.artifacts.length, 1);
	const [artifact] = pkg.artifacts;
	const shipped = readFileSync(resolve(dirname(receiptPath), artifact.path));
	assert.equal(digest(shipped), artifact.sha256);
	// Different zlib versions can compress the same tar stream differently.
	// Bind the actual archive above and compare all headers, padding and files here.
	const expected = gunzipSync(archive);
	assert(gunzipSync(shipped, { maxOutputLength: expected.length }).equals(expected),
		"Installed files differ from the verified npm archive: " + pkg.name);
	artifacts[pkg.name] = { version: pkg.version, archive: artifact.sha256, tree: installed.tree };
	if(pkg.name === component) files = installed.files;
}
const metadata = file => JSON.parse(files.get("metadata/compiler/" + file));
const { sourceIdentity } = metadata("javascript-wasm-component.json");
const { declarations } = metadata("binding-ir.json");
execFileSync(process.execPath, ["demos/check-package.mjs", "lean-discount"]);
const audit = JSON.parse(read("runtime/proof-audit.json"));
assert.equal(audit.checker, "Lean v" + sourceIdentity.leanVersion);
assert.equal(audit.sourceFiles["Discount.lean"].sha256, sourceIdentity.modules.find(m => m.module === "Discount").source.sha256);
const revision = "56f82a4757ec7d0f3f7f8ce838592f7d53468629";
const root = "demos/lean-discount/";
const source = "https://github.com/seanmorris/lean-bridge/blob/" + revision + "/" + root;
for(const [file, info] of Object.entries(audit.sourceFiles))
	assert.equal(digest(execFileSync("git", ["show", revision + ":" + root + file])), info.sha256);

// Explicit choices, not claims inferred from a theorem mentioning a name.
const selections = {
	allocateDiscount: {
		theorem: "allocation_exact"
		, assumes: "The allocation returned ok for this order."
		, summary: "Line discounts sum to the coupon. Paid amounts plus the coupon equal the gross total."
		, checks: "Ascending unique IDs, positive quantities, and a coupon within the eligible total."
	}
	, validateAllocation: {
		theorem: "validate_iff"
		, assumes: "No extra hypothesis on Lean orders and allocations."
		, summary: "Returns true exactly when allocation succeeds with the supplied receipt."
		, checks: "Recomputes the split and compares the full allocation, including line order."
	}
	, calculateRefund: {
		theorem: "refund_checked"
		, assumes: "The refund returned ok. The application supplies the prior count."
		, summary: "The allocation matches the order and cumulative credit is bounded by the line paid."
		, checks: "Matching allocation, known item, and counts within the purchased quantity."
	}
};
const symbols = [];
for(const [symbol, selection] of Object.entries(selections))
{
	const declaration = declarations.find(d => d.name === symbol);
	const lean = declaration.source.declaration;
	assert.equal(lean, "Discount." + symbol);
	assert(audit.theorems.includes(selection.theorem));
	const theorem = "Discount." + selection.theorem;
	const output = execFileSync("lean", ["--stdin"], {
		cwd: demo
		, env: { ...process.env, LEAN_PATH: resolve("build/gallery/proofs/lean-discount") }
		, input: `import Proof\n#check ${theorem}\n#print axioms ${theorem}\n`
		, encoding: "utf8"
	});
	const [statement, deps] = output.trim().split("\n'" + theorem + "' depends on axioms: ");
	assert(statement.startsWith(theorem + " ") && statement.includes(lean + " "));
	const axioms = deps.slice(1, -1).split(", ");
	assert(axioms.every(a => ["propext", "Classical.choice", "Quot.sound"].includes(a)));
	const line = read("Proof.lean").toString().split("\n").findIndex(s => s.startsWith("theorem " + selection.theorem + " "));
	assert(line >= 0);
	const start = declaration.source.extensions["lean-lang.org/source-position"].startLine;
	assert(read("Discount.lean").toString().split("\n")[start - 1].includes(symbol));
	symbols.push({ symbol, lean, ...selection, theorem, statement, axioms
		, conjectureHypotheses: []
		, proof: source + "Proof.lean#L" + (line + 1)
		, implementation: source + "Discount.lean#L" + start });
}
console.log(JSON.stringify({
	schemaVersion: 1, component, receiptSha256: result.receiptSha256
	, artifacts
	, checker: audit.checker
	, sources: audit.sourceFiles
	, symbols }, null, 2));
