/**
 * Show that the check the build runs is sensitive to each decision in the
 * reviewed contract. Run it from the root of an engine tree. The two
 * arguments are a package archive built by the ordinary route, whose
 * contract is the compiler's own projection of the same sources, and a
 * path to write the result to.
 *
 * Every wrong contract must be refused by one of the three layers the
 * build applies in order: the schema, the rules for reviewed contracts, or
 * the comparison with the compiled projection. Every allowed change must
 * pass all three.
 *
 * @file
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { allowed, changed, wrong } from "./mutations.mjs";
import { review } from "./review.mjs";

const [archive, output] = process.argv.slice(2).map(path => resolve(path));
const load = path => import(pathToFileURL(join(process.cwd(), path)).href);
const { validateReviewedOwnedSource } = await load("src/analyze/reviewed-owned-source.mjs");
const { reviewedContractDifference } = await load("src/analyze/reviewed-source.mjs");
const { canonicalizeJsonValue } = await load("src/binding-ir/canonical.mjs");
const { sha256 } = await load("src/capsule/node.mjs");

const member = "package/metadata/compiler/binding-ir.json";
const compiled = JSON.parse(execFileSync("tar", ["-xzOf", archive, member], { maxBuffer: 1 << 28 }));
const ordered = document => ({ ...document
	, declarations: document.declarations.map(item => ({ ...item, effects: item.effects.toSorted() })) });

// The same three layers, in the order the build applies them.
const judge = document => {
	const source = JSON.stringify(document);
	const record = {
		schemaVersion: 1
		, path: "reviewed.binding-ir.json"
		, source
		, sourceSha256: sha256(Buffer.from(source))
		, semanticSha256: sha256(canonicalizeJsonValue(document))
	};
	try
	{
		validateReviewedOwnedSource(record);
	}
	catch(error)
	{
		const rules = error.code === "reviewed-ir-build-unsupported";
		return { layer: rules ? "rules" : "schema", detail: rules ? error.details.path : error.code ?? error.name };
	}
	const field = reviewedContractDifference(ordered(document), ordered(compiled));
	return field ? { layer: "comparison", detail: field } : null;
};

assert.equal(judge(review), null, "the unchanged contract must pass");
const refused = wrong.map(([name, change]) => {
	const verdict = judge(changed(change));
	assert.notEqual(verdict, null, `not refused: ${name}`);
	return { name, ...verdict };
});
const passed = allowed.map(([name, change]) => {
	assert.equal(judge(changed(change)), null, `refused: ${name}`);
	return name;
});
assert.equal(new Set(refused.map(item => item.name)).size, refused.length);
const layers = Object.fromEntries(["schema", "rules", "comparison"].map(layer => [
	layer, refused.filter(item => item.layer === layer).length
]));
writeFileSync(output, JSON.stringify({ unchanged: "passes", refused, layers, allowed: passed }, null, 2) + "\n");
console.log(`Refused ${refused.length} wrong contracts`, JSON.stringify(layers), `and passed ${passed.length} allowed changes`);
