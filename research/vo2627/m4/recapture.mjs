/**
 * Recreate the C handoff for the new loader. M1's observer deliberately
 * keeps small files only, so it does not retain the linked C archive.
 *
 * @file
 */
import assert from "node:assert/strict";
import { cpSync, copyFileSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { digest } from "../m3/common.mjs";
const load = path => import(resolve(path));
const { buildCanonicalProject } = await load("src/build/canonical-build.mjs");
const { copyPackageSetHandoff } = await load("tests/helpers/package-set.mjs");
const { genericRecordEnvironment } = await load("tests/helpers/generic-record-packages.mjs");
const environment = genericRecordEnvironment(["c"]);
for(const route of ["ordinary", "reviewed"])
{
	const base = join(import.meta.dirname, "../m1/v1", route, "c");
	const root = join(process.argv[2], route);
	const projectRoot = join(root, "project"), outputRoot = join(root, "release");
	mkdirSync(root);
	cpSync("tests/fixtures/onboarding/generic-records", projectRoot, { recursive: true });
	copyFileSync(join(base, "exports.json"), join(projectRoot, "lean-bridge.exports.json"));
	if(route === "reviewed") copyFileSync(join(base, "approval.json"), join(projectRoot, "api.binding-ir.json"));
	await buildCanonicalProject({ projectRoot, outputRoot, targets: ["c"], environment });
	const handoff = join(root, "handoff");
	await copyPackageSetHandoff(outputRoot, handoff);
	rmSync(projectRoot, { recursive: true });
	rmSync(outputRoot, { recursive: true });
	const expected = JSON.parse(readFileSync(join(base, "consumer.json")));
	for(const [path, sha] of Object.entries(expected.archives))
		assert.equal(digest(readFileSync(join(handoff, path))), sha);
	console.log(route, "C archive matches M1");
}
