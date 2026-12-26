/** @file Verify Ruby cursors, deferred results, and retained callbacks in offline clients. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { exerciseGem } from "./rubygems.mjs";

const guide = (await readFile("docs/consume/ruby.md", "utf8")).split("### Read a cursor or task signature\n")[1].split("\n### ")[0];
const cases = {
	counting: ["numbers", "at_error", "Cursor[::Integer]", "Count from zero", "0\n1\nstep"]
	, timers: ["later", "n", "Task[::Integer]", "Triple the input", "42"]
	, retained: ["repeat_call", "s, f = nil, &block", "Task[::String]", "Apply the same Ruby function", "go!!"]
};
const rows = [];
for(const route of process.argv[3] ? [process.argv[3]] : ["ordinary", "reviewed"])
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	for(const name of process.argv[4] ? [process.argv[4]] : Object.keys(cases))
	{
		assert.ok(Object.hasOwn(cases, name));
		const [method, params, result, help, expected] = cases[name];
		const release = resolve(process.argv[2], route, name, "release");
		const example = guide.split("\x60\x60\x60ruby\n").find(s => s.startsWith('require "lean_bridge/' + name + '"')).split("\x60\x60\x60")[0];
		const client = await readFile(new URL(name + ".rb", import.meta.url), "utf8");
		rows.push(await exerciseGem(release, name, async ({ test, source, rbs }) => {
			assert.ok(source.includes(`def self.${method}(${params})`));
			const args = name === "retained" ? "::String s, _Callback[::String, ::String] f" : "::Integer " + params;
			assert.ok(rbs.includes(`def self.${method}: (${args}) -> ${result}`));
			if(route === "reviewed") for(const text of [source, rbs]) assert.ok(text.includes(help));
			if(name === "timers") assert.ok(rbs.includes("PullStream[(Ok[::Integer] | Err[::String])]"));
			if(name === "retained") assert.ok(rbs.includes("| (::String s) { (::String) -> ::String } -> Task[::String]"));
			const output = await test(example);
			assert.equal(output, expected);
			assert.equal(await test(client), "ok");
			return { name, route, method, params, result, output
				, guideSha256: sha256(example), clientSha256: sha256(client) };
		}));
	}
}
console.log(JSON.stringify(rows, null, 2));
