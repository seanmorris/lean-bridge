/**
 * Give the real build a wrong contract and require it to stop. Run it from
 * the root of an engine tree with the build environment set. The three
 * arguments are the Lean source directory, a work directory, and the
 * directory that holds this file.
 *
 * The contract says `lookup` cannot fail. It passes the schema and the
 * rules for reviewed contracts, so only the comparison with a fresh
 * elaboration can catch it. The build must end with the source-mismatch
 * error, name the differing decision, and leave no release behind.
 *
 * @file
 */
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { changed, wrong } from "./mutations.mjs";

const [sourceRoot, workRoot, here] = process.argv.slice(2).map(path => resolve(path));
const name = "lookup cannot fail", configuration = "lean-bridge.exports.json";
const [, change] = wrong.find(([label]) => label === name);
const walk = (root, base = root) => readdirSync(root).flatMap(entry => {
	const path = join(root, entry);
	return statSync(path).isDirectory() ? walk(path, base) : [relative(base, path)];
});
const project = join(workRoot, "refused-project"), release = join(workRoot, "refused-release");
mkdirSync(project);
for(const file of walk(sourceRoot).filter(file => file !== configuration))
	cpSync(join(sourceRoot, file), join(project, file), { recursive: true });
writeFileSync(join(project, "reviewed.binding-ir.json"), JSON.stringify(changed(change), null, 2) + "\n");
cpSync(join(here, configuration), join(project, configuration));

const { buildCanonicalProject } = await import(pathToFileURL(join(process.cwd(), "src/build/canonical-build.mjs")).href);
let failure = null;
try
{
	await buildCanonicalProject({ projectRoot: project, outputRoot: release, targets: ["npm"], environment: process.env });
}
catch(error)
{
	failure = error;
}
assert.notEqual(failure, null, "the build accepted a wrong contract");
// The build may wrap the compiler's error. Find the original in the chain.
const chain = [];
for(let error = failure; error; error = error.cause) chain.push(error);
const text = JSON.stringify(chain.map(error => [error.code, error.message, error.details]));
assert.ok(text.includes("reviewed-ir-source-mismatch"), text.slice(0, 2000));
assert.ok(text.includes("YamlViews.lookup") || text.includes("result.type"), text.slice(0, 2000));
assert.equal(existsSync(join(release, "package-set-receipt.json")), false);
const field = /bindingIr\.[A-Za-z0-9_.[\]]+/u.exec(text)?.[0] ?? null;
writeFileSync(join(workRoot, "refused.json"), JSON.stringify({
	contract: name, error: "reviewed-ir-source-mismatch", field, released: false
}, null, 2) + "\n");
console.log(`The build refused the contract in which ${name}`, field ?? "");
