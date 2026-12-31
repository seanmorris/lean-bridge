/**
 * Reproduce both routes and every profile from separate compiler runs.
 * Emit only canonical IR, public spelling data, digests and diagnostics.
 *
 * @file
 */
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { canonical, digest } from "./common.mjs";
import { authority, encode } from "./contract.mjs";
import { checkPackage, planPackage } from "./gate.mjs";
import { hosts } from "./generators.mjs";
import { independentReview } from "./review.mjs";

const [one, two, target] = process.argv.slice(2).map(p => resolve(p));
assert.notEqual(one, two);
const load = dir => ({
	bytes: readFileSync(join(dir, "compiler.json"))
	, inputs: JSON.parse(readFileSync(join(dir, "inputs.json")))
});
const ordinary = load(one), reviewed = load(two);
assert.deepEqual(ordinary, reviewed);
mkdirSync(target);
const save = (name, data) => writeFileSync(join(target, name), data);
const echo = JSON.parse(readFileSync(new URL("echoBox.json", import.meta.url)));
const hash = value => digest(canonical(value));
const profiles = [], receipts = [], spellings = {};
const cases = [["default", []], ["echoBox", echo]];
for(const [selection, overrides] of cases)
{
	const policy = { overrides };
	const fromLean = authority(ordinary, policy);
	const review = encode(independentReview(), overrides);
	const ir = fromLean.verify(review);
	assert.equal(digest(review), digest(authority(reviewed, policy).encoded));
	if(selection === "default")
	{
		save("api.binding-ir.v5.json", review);
		save("public-names.json", JSON.stringify({
			version: ir.bindings.version
			, types: ir.bindings.types
			, functions: ir.bindings.functions
		}, null, 2) + "\n");
	}
	const successes = [];
	for(const profile of hosts)
	{
		const direct = { route: "ordinary", profile };
		const authored = { route: "reviewed", profile, review };
		if((selection === "default" && profile === "rust") || (selection === "echoBox" && profile === "perl"))
		{
			const refusal = (evidence, request) => {
				try
				{
					planPackage(evidence, request, policy);
				}
				catch(error)
				{
					const { code, path, otherPath } = error;
					return { code, path, otherPath };
				}
				assert.fail("Expected a host refusal in " + profile);
			};
			const error = refusal(ordinary, direct);
			assert.equal(error.code, profile === "rust" ? "keyword" : "unsupported-override");
			assert.equal(error.path, "Probe.box");
			assert.equal(error.otherPath, profile === "rust" ? "keyword:rust:box" : "rule:perl:declaration");
			assert.deepEqual(error, refusal(reviewed, authored));
			profiles.push({ selection, profile, status: "refused", error });
			continue;
		}
		const a = JSON.parse(await checkPackage(ordinary, direct, policy));
		const b = JSON.parse(await checkPackage(reviewed, authored, policy));
		assert.equal(a.plan.review, null);
		assert.equal(b.plan.review, digest(review));
		assert.deepEqual({ ...a.plan, route: "reviewed", review: digest(review) }, b.plan);
		assert.deepEqual(a.outputs, b.outputs);
		const { symbols } = planPackage(ordinary, direct, policy);
		assert.equal(symbols.length, 53);
		assert.equal(hash(symbols), a.plan.symbols);
		const names = symbols.map(s => [s.site, s.symbol]);
		if(selection === "default") spellings[profile] = names;
		else if(profile === "rust") spellings[profile] = names;
		else
		{
			const unchanged = rows => rows.filter(([site]) => site !== "Probe.box").sort();
			assert.deepEqual(unchanged(names), unchanged(spellings[profile]));
		}
		const renamed = names.find(([site]) => site === "Probe.box")[1];
		receipts.push({ selection, ordinary: a, reviewed: b });
		profiles.push({
			selection, profile, status: "matched", box: renamed
			, strings: Object.keys(a.outputs).length, outputDigest: hash(a.outputs)
		});
		successes.push(profile);
	}
	assert.equal(successes.length, 16);
	console.log(selection, "matched across both routes in", successes.length, "of", hosts.length, "contexts");
}
save("profiles.json", JSON.stringify({ scope: "source-only", profiles }, null, 2) + "\n");
save("receipts.json", canonical(receipts));
save("symbols.json", canonical(spellings));
