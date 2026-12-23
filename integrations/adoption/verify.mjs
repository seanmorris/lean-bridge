/** @file Match each package and proof record to the same Lean implementation. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const sha256 = data => createHash("sha256").update(data).digest("hex");
const project = JSON.parse(readFileSync("package.json", "utf8"));
const expected = {};
const summaries = [];
for(const name of ["discount", "matching"])
{
	const bytes = readFileSync("packages/" + name + ".json");
	assert.equal(sha256(bytes), project.receipts[name], name + " receipt changed");
	const receipt = JSON.parse(bytes);
	assert.equal(receipt.component.name, name);
	const dir = "audit/" + name + "/";
	const record = readFileSync(dir + "proof-audit.json");
	assert.equal(sha256(record), project.audits[name], name + " proof record changed");
	const audit = JSON.parse(record);
	const moduleFile = name === "discount" ? "Discount.lean" : "Matching.lean";
	const implementation = readFileSync(dir + moduleFile);
	const proof = readFileSync(dir + "Proof.lean");
	assert.deepEqual(audit.sourceFiles, {
		[moduleFile]: { bytes: implementation.length, sha256: sha256(implementation) }
		, "Proof.lean": { bytes: proof.length, sha256: sha256(proof) }
	}, name + " sources differ from the proof record");

	// Mirror inspectLeanProject's ordered file hashes. Proof.lean is checked
	// separately by Lean and is not an input to the shipped implementation.
	const inputs = [moduleFile, "lakefile.toml", "lean-bridge.exports.json", "lean-toolchain"];
	const tree = inputs.sort((a, b) => a.localeCompare(b, "en"))
		.map(file => sha256(file === moduleFile ? implementation : readFileSync(dir + file)) + "  " + file + "\n").join("");
	assert.equal(sha256(tree), receipt.source.treeSha256, name + " build inputs differ from the package receipt");
	for(const pkg of receipt.packages)
	{
		const [artifact] = pkg.artifacts;
		assert.match(artifact.path, /^[@A-Za-z0-9_.+-]+\.tgz$/u);
		const file = "packages/" + artifact.path;
		assert.equal(sha256(readFileSync(file)), artifact.sha256, file + " changed");
		if(Object.hasOwn(expected, pkg.name)) assert.equal(expected[pkg.name], "file:" + file);
		expected[pkg.name] = "file:" + file;
	}
	summaries.push(name + " (" + audit.checker + "): " + audit.assurance,
		"  " + dir + "Proof.lean: " + audit.theorems.join(", "));
}
assert.equal(Object.keys(expected).length, 3);
assert.deepEqual(project.dependencies, expected);
console.log("Both components and their shared runtime match the receipts.");
console.log(summaries.join("\n"));
