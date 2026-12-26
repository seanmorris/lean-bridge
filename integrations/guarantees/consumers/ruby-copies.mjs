/** @file Run documented Ruby calls against ordinary and reviewed installed gems. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { exerciseGem } from "./rubygems.mjs";

const guide = await readFile("docs/consume/ruby.md", "utf8");
const snippets = title => guide.split("### " + title + "\n")[1].split("\n### ")[0]
	.split("\x60\x60\x60ruby\n").slice(1).map(text => text.split("\x60\x60\x60")[0]);
const intervals = snippets("Check an interval before using it");
const [inspect] = snippets("Read a theorem without calling Lean");
const [capacity, parties] = snippets("Reserve seats");
const client = await readFile(new URL("intervals.rb", import.meta.url), "utf8");
const rows = [];
for(const route of process.argv[3] ? [process.argv[3]] : ["ordinary", "reviewed"])
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	const reviewed = route === "reviewed";
	const specs = {
		intervals: {
			args: { width: [reviewed ? "interval" : "value"], widths: ["rows"] }
			, examples: intervals
			, expected: ["[[7]]\n[[17]]", '["interval.reversed", [1, 0, "hi"]]']
			, theorems: ["Intervals.ordered", "Intervals.accepts", "Intervals.keeps", "Intervals.distance"]
		}
		, capacity: {
			args: { reserve: reviewed ? ["requested_seats", "available_seats"] : ["group_size", "seats_left"] }
			, examples: [capacity], expected: ["8"], theorems: ["Capacity.fits"]
		}
		, parties: {
			args: { guests: [reviewed ? "head_count" : "group_size"], rows: [reviewed ? "groups" : "bookings"] }
			, examples: [parties], expected: ["[1, 1]\n[[1], [3, 0]]"], theorems: []
		}
	};
	const requested = process.argv[4];
	if(requested) assert.ok(Object.hasOwn(specs, requested));
	for(const [name, spec] of Object.entries(specs))
	{
		if(requested && requested !== name) continue;
		const release = resolve(process.argv[2], route, name, "release");
		rows.push(await exerciseGem(release, name, async ({ test, read, rbs, source }) => {
			const ir = JSON.parse(await read("lean-bridge/component/binding-ir.json"));
			const claims = ir.declarations.flatMap(d => d.source.extensions["lean-lang.org/checked-claims"] ?? []);
			assert.deepEqual(claims.map(c => c.theorem).sort(), [...spec.theorems].sort());
			for(const claim of claims)
			{
				assert.ok(rbs.includes(claim.theorem) && source.includes(claim.theorem));
				assert.ok(claim.notation && Array.isArray(claim.axioms));
			}
			const component = name[0].toUpperCase() + name.slice(1);
			const header = `require "lean_bridge/${name}"\napi = LeanBridge::${component}\n`;
			for(const [fn, names] of Object.entries(spec.args))
			{
				const signature = rbs.split("def self." + fn + ": (")[1].split(") ->")[0];
				assert.deepEqual(signature.split(", ").map(part => part.split(" ").at(-1)), names);
				assert.equal(await test(header + `puts api.method(:${fn}).parameters.map(&:last)`), names.join("\n"));
			}
			const output = [];
			for(const example of spec.examples) output.push(await test(example));
			assert.deepEqual(output, spec.expected);
			if(name === "intervals")
			{
				assert.ok(rbs.includes("Building " + spec.args.width[0] + " with Intervals.make"));
				assert.ok(rbs.includes("Calling width — Intervals.distance"));
				const report = claims.flatMap(c => [
					c.subject + ": " + c.theorem, c.statement, JSON.stringify(c.axioms)
				]).join("\n");
				assert.equal(await test(inspect + '\nraise if defined?(LeanBridge::Intervals)\n'), report);
				assert.equal(await test(client), "ok");
			}
			if(name === "capacity")
			{
				assert.ok(!rbs.includes("module Checked"));
				await test(header + `raise if api.const_defined?(:Checked, false)
begin
  api.reserve(2**32, 1)
  raise "expected UInt32 rejection"
rescue RangeError
  raise unless api.reserve(1, 8) == 1
end`);
			}
			if(name === "parties")
				await test(header + `bad = api::Checked::RowsInput.try_create([[2], [4, 0]])
raise unless bad.code == "validation.rejected" && bad.path == [1, 1]
rows = [[2], [4, 1]]
saved = api::Checked::RowsInput.create(rows)
rows[0].clear
raise unless saved.call == [[1], [3, 0]]`);
			return {
				name, route, args: spec.args, theorems: spec.theorems, output
				, guideSha256: spec.examples.map(code => sha256(code))
				, ...name === "intervals" ? { clientSha256: sha256(client), inspectSha256: sha256(inspect) } : {}
			};
		}));
	}
}
console.log(JSON.stringify(rows, null, 2));
