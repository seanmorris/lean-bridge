/** @file Check fixed and caller-supplied limits in ordinary and reviewed Ruby gems. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { exerciseGem } from "./rubygems.mjs";

const guide = await readFile("docs/consume/ruby.md", "utf8");
const example = guide.split("### Check a seat index\n")[1].split("\x60\x60\x60ruby\n")[1].split("\x60\x60\x60")[0];
const client = await readFile(new URL("bounds.rb", import.meta.url), "utf8");
const rows = [];
for(const route of process.argv[3] ? [process.argv[3]] : ["ordinary", "reviewed"])
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	const args = route === "ordinary" ? {
		seat: ["seats", "index"], day: ["weekday"]
		, ticket: ["start", "seats", "offset"]
	} : {
		seat: ["seat_count", "seat_index"], day: ["day_index"]
		, ticket: ["first_seat", "row_size", "position"]
	};
	const release = resolve(process.argv[2], route, "bounds", "release");
	rows.push(await exerciseGem(release, "bounds", async ({ test, rbs, source }) => {
		const header = 'require "lean_bridge/bounds"\napi = LeanBridge::Bounds\n';
		for(const [fn, names] of Object.entries(args))
		{
			const factory = fn[0].toUpperCase() + fn.slice(1) + "Input";
			const signature = names.map(name => "::Integer " + name).join(", ");
			assert.ok(rbs.includes(`def self.${fn}: (${signature}) -> ::Integer`));
			const methods = rbs.split("class " + factory + "\n")[1].split("\n      end")[0];
			assert.ok(methods.includes(`def self.create: (${signature}) -> ${factory}`));
			assert.ok(methods.includes(`def self.try_create: (${signature}) -> (${factory} | Issue)`));
			const rule = names.at(-1) + " is below " + (names.at(-2) ?? "7");
			assert.ok(rbs.includes(rule) && source.includes(rule), rule);
			assert.equal(await test(header + `input = api::Checked::${factory}
[api.method(:${fn}), input.method(:create), input.method(:try_create)].each do |method|
  puts method.parameters.map(&:last)
end`), [...names, ...names, ...names].join("\n"));
		}
		const output = await test(example);
		assert.equal(output, '4\n["validation.fin", 1, 0]\n5');
		assert.equal(await test(client), "ok");
		return {
			name: "bounds", route, args, output
			, guideSha256: sha256(example), clientSha256: sha256(client)
		};
	}));
}
console.log(JSON.stringify(rows, null, 2));
