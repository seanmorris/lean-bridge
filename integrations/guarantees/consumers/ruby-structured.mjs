/** @file Exercise callable and block signatures in relocated Ruby gems. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { exerciseGem } from "./rubygems.mjs";

const guide = await readFile("docs/consume/ruby.md", "utf8");
const signature = guide.split("### Read a callback signature\n")[1].split("\x60\x60\x60rbs\n")[1].split("\x60\x60\x60")[0];
const example = guide.split("### Structured callback values\n")[1].split("\x60\x60\x60ruby\n")[1].split("\x60\x60\x60")[0];
const fixture = name => readFile("tests/fixtures/structured-callable-consumers/" + name + ".rb", "utf8");
const client = await fixture("ruby"), values = await fixture("ruby-values");
const rows = [];
for(const route of process.argv[3] ? [process.argv[3]] : ["ordinary", "reviewed"])
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	const release = resolve(process.argv[2], route, "structured", "release");
	rows.push(await exerciseGem(release, "structured", async ({ test, source, rbs }) => {
		const [value, callback] = route === "ordinary" ? ["value", "callback"] : ["value0", "value1"];
		for(const text of [source, rbs])
		{
			assert.ok(text.includes("Pass " + callback + " as a callable or a block, but not both."));
			assert.ok(text.includes("Call the returned function on this thread."));
		}
		assert.ok(source.includes(`def call_record(${value}, ${callback} = nil, &block)`));
		assert.ok(rbs.includes(`def self.call_record: (Payload ${value}, ^(Payload) -> Payload ${callback}) -> Payload`));
		assert.ok(rbs.includes(`| (Payload ${value}) { (Payload) -> Payload } -> Payload`));
		assert.ok(rbs.includes("interface _MakeRecordClosure\n      def call: (bool, Payload) -> Payload"));
		if(route === "ordinary") assert.ok(rbs.includes(signature.trimEnd().replaceAll("\n", "\n    ")));
		assert.equal(await test(example), "");
		const { api, checks, calls, rejected, shapes } = JSON.parse(await test(client, { "ruby-values.rb": values }));
		assert.ok(api.endsWith("/lib/lean_bridge/structured.rb"));
		assert.ok(checks > 10000 && calls >= 1500 && rejected >= 300);
		assert.deepEqual(shapes, ["array", "list", "option", "result", "tuple", "record", "variant", "alias"]);
		return {
			name: "structured", route, value, callback
			, checks, calls, rejected, shapes
			, guideSha256: sha256(example)
			, clientSha256: sha256(client)
			, valuesSha256: sha256(values)
		};
	}));
}
console.log(JSON.stringify(rows, null, 2));
