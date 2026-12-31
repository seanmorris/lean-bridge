/**
 * Check recorded source plans and their cross-route identities offline.
 * The full replay additionally regenerates every output from clean inputs.
 *
 * @file
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bindingMap } from "./bindings.mjs";
import { canonical, digest } from "./common.mjs";
import { hosts, generatorIdentity } from "./generators.mjs";
import { hostSymbols } from "./symbols.mjs";
import { independentReview } from "./review.mjs";

const read = file => readFileSync(new URL(file, import.meta.url), "utf8");
const load = file => JSON.parse(read(file));
const hash = value => digest(canonical(value));
const document = load("evidence/api.binding-ir.v5.json");
const report = load("evidence/profiles.json");
const receipts = load("evidence/receipts.json");
const spellings = load("evidence/symbols.json");
const schema = digest(read("binding-ir-closed.schema.json"));
const compiler = hash(load("../m2/evidence/inputs.json"));
const review = independentReview();
const version = document.bindings.version;
const { types, functions } = document.bindings;
assert.deepEqual(load("evidence/public-names.json"), { version, types, functions });
assert.equal(new Set(hosts).size, 17);
assert.equal(report.scope, "source-only");
assert.equal(report.profiles.length, 34);
assert.equal(receipts.length, 32);
assert.deepEqual(Object.keys(spellings).sort(), hosts.toSorted());
const check = (row, profile, selection) => row.selection === selection && row.profile === profile;
for(const selection of ["default", "echoBox"])
{
	const overrides = selection === "default" ? [] : load("echoBox.json");
	const bindings = bindingMap(review, overrides);
	const ir = hash({ ...document, ...review, bindings });
	for(const profile of hosts)
	{
		const row = report.profiles.find(r => check(r, profile, selection));
		const pair = receipts.find(r => check({ selection: r.selection, profile: r.ordinary.plan.generator.id }, profile, selection));
		if((profile === "rust" && selection === "default") || (profile === "perl" && selection === "echoBox"))
		{
			assert.equal(row.status, "refused");
			assert.equal(pair, undefined);
			assert.throws(() => hostSymbols(profile, bindings), row.error);
			continue;
		}
		assert.equal(row.status, "matched");
		const symbols = hostSymbols(profile, bindings);
		if(profile === "rust" || selection === "default")
			assert.deepEqual(symbols.map(s => [s.site, s.symbol]), spellings[profile]);
		assert.equal(row.box, symbols.find(s => s.site === "Probe.box").symbol);
		const { ordinary, reviewed } = pair;
		const expected = {
			schemaVersion: 1, kind: "closed-copy-source-plan", route: "ordinary"
			, generator: generatorIdentity(profile)
			, irVersion: 5
			, irKind: "lean-closed-copy"
			, ir, schema, compiler, review: null, bindings: hash(bindings)
			, symbols: hash(symbols), surface: ordinary.plan.surface
		};
		assert.deepEqual(ordinary.plan, expected);
		assert.deepEqual(reviewed.plan, { ...expected, route: "reviewed", review: ir });
		assert.deepEqual(ordinary.outputs, reviewed.outputs);
		assert.ok(Object.keys(ordinary.outputs).length > 0);
		assert.equal(Object.keys(ordinary.outputs).length, row.strings);
		assert.equal(hash(ordinary.outputs), row.outputDigest);
		for(const sha of [ordinary.plan.surface, ...Object.values(ordinary.outputs)])
			assert.match(sha, /^[a-f0-9]{64}$/u);
	}
}
console.log("Verified 32 matching pairs of source plans and two expected refusals across 17 profiles");
