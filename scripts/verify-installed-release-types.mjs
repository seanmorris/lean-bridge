#!/usr/bin/env node
/**
 * Verify the offline compiler inputs against the original GitHub Actions ZIPs.
 * Usage: node scripts/verify-installed-release-types.mjs DIRECTORY
 * Store the original uploads as DIRECTORY/<artifact-id>.zip. No network access.
 *
 * @file
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { sha256 } from "../src/capsule/node.mjs";
import { readClosedPackageTarGz } from "../tests/helpers/closed-package-tar.mjs";

assert.equal(process.argv.length, 3, "Expected a directory of original Actions archives");
const inputs = JSON.parse(readFileSync("tests/fixtures/installed-release-types/declarations.json"));
const checked = new Map();
for(const [name, { artifact, digest, file, routes }] of Object.entries(inputs))
{
	assert.ok(Number.isSafeInteger(artifact));
	const zip = join(process.argv[2], artifact + ".zip");
	if(!checked.has(zip)) checked.set(zip, sha256(readFileSync(zip)));
	assert.equal(checked.get(zip), digest, zip);
	for(const route of ["ordinary", "reviewed"])
	{
		const { member, packageSha256, declarationSha256, source } = routes[route];
		assert.match(member, /^[\w@.][\w@./+-]*\.tgz$/u);
		assert.ok(member.split("/").some(part => part === route || part.startsWith(route + "-")));
		const bytes = execFileSync("unzip", ["-p", zip, member], { maxBuffer: 32 << 20 });
		assert.equal(sha256(bytes), packageSha256, member);
		const files = readClosedPackageTarGz(bytes, { root: "package" });
		assert.equal(JSON.parse(files.get("package.json")).name, name);
		assert.equal(sha256(files.get(file)), declarationSha256, file);
		assert.deepEqual(files.get(file), Buffer.from(source), member);
	}
	console.log(name, "ordinary and reviewed declarations verified");
}
