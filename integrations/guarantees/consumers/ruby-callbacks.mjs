/** @file Verify callback and closure diagnostics with installed Ruby packages. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { exerciseGem } from "./rubygems.mjs";

const guide = (await readFile("docs/consume/ruby.md", "utf8"))
	.split("### Find out why a callback failed\n")[1].split("\n### ")[0];
const examples = guide.split("\x60\x60\x60ruby\n").slice(1).map(block => block.split("\x60\x60\x60")[0]);
assert.equal(examples.length, 2);
const client = await readFile(new URL("callbacks.rb", import.meta.url), "utf8");
const baseline = await readFile("tests/fixtures/callback-subtype-consumers/ruby.rb", "utf8");
const rows = [];
for(const route of process.argv[3] ? [process.argv[3]] : ["ordinary", "reviewed"])
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	const name = "callbacksubtypes", parameter = route === "ordinary" ? "callback" : "handler";
	const release = resolve(process.argv[2], route, name, "release");
	rows.push(await exerciseGem(release, name, async ({ test, rbs, source }) => {
		for(const code of [source, rbs])
		{
			assert.ok(code.includes("Lean: CallbackSubtypes.callHost (CallbackSubtypes.lean:"));
			assert.ok(code.includes("Use with_recovery for " + parameter));
			assert.ok(code.includes("Call the returned function on this thread."));
		}
		assert.ok(source.includes("def call_host(" + parameter + ")"));
		assert.ok(rbs.includes("def self.call_host: (WithRecovery[^(::Integer) -> ::Integer, ::Integer] " + parameter + ")"));
		assert.ok(rbs.includes("def call: (::Integer, ::Integer) -> ::Integer"));
		const output = [];
		for(const example of examples) output.push(await test(example));
		assert.deepEqual(output, [
			'["validation.callback.recovery", ["recovery"]]\n2'
			, '["validation.closure.argument", [1, "value"]]\nnil'
		]);
		assert.equal(await test(client), "ok");
		const ordinary = await test(baseline);
		assert.match(ordinary, /^callback-subtype-language-ok:[1-9]\d*$/u);
		return {
			name, route, parameter, output, ordinary
			, guideSha256: examples.map(code => sha256(code))
			, clientSha256: sha256(client), baselineSha256: sha256(baseline)
		};
	}));
}
console.log(JSON.stringify(rows, null, 2));
