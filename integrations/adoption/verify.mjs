/** @file Check the two demo receipts and three local archives before installing. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const sha256 = data => createHash("sha256").update(data).digest("hex");
const project = JSON.parse(readFileSync("package.json", "utf8"));
const expected = {};
for(const name of ["discount", "matching"])
{
	const bytes = readFileSync("packages/" + name + ".json");
	assert.equal(sha256(bytes), project.receipts[name], name + " receipt changed");
	const receipt = JSON.parse(bytes);
	assert.equal(receipt.component.name, name);
	for(const pkg of receipt.packages)
	{
		const [artifact] = pkg.artifacts;
		assert.match(artifact.path, /^[@A-Za-z0-9_.+-]+\.tgz$/u);
		const file = "packages/" + artifact.path;
		assert.equal(sha256(readFileSync(file)), artifact.sha256, file + " changed");
		if(Object.hasOwn(expected, pkg.name)) assert.equal(expected[pkg.name], "file:" + file);
		expected[pkg.name] = "file:" + file;
	}
}
assert.equal(Object.keys(expected).length, 3);
assert.deepEqual(project.dependencies, expected);
console.log("Both components and their shared runtime match the receipts.");
