/** @file Check what Ruby sees when a Lean library imports a host class. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { exerciseGem } from "./rubygems.mjs";

const guide = (await readFile("docs/consume/ruby.md", "utf8")).split("### Supply a Ruby object to Lean\n")[1].split("\n### ")[0];
const snippets = guide.split("\x60\x60\x60ruby\n").slice(1).map(part => part.split("\x60\x60\x60")[0]);
const box = snippets.find(s => s.startsWith("class Box"));
const cases = {
	workshop: ["reader", "Add the argument", "17\ntrue\n42\n[51, 52]"]
	, station: ["switch_meters", "Swap the meters", ""]
	, workers: ["relay", "Pass the box", "true"]
};
const fixture = name => readFile("tests/fixtures/ruby-host-" + name + "/consumer.rb", "utf8");
const rows = [];
for(const route of process.argv[3] ? [process.argv[3]] : ["ordinary", "reviewed"])
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	for(const name of process.argv[4] ? [process.argv[4]] : Object.keys(cases))
	{
		assert.ok(Object.hasOwn(cases, name));
		const [method, help, expected] = cases[name];
		const release = resolve(process.argv[2], route, name, "release");
		let example = box + snippets.find(s => s.startsWith('require "lean_bridge/' + name + '"'));
		let client;
		if(name === "workshop")
		{
			example += snippets.find(s => s.includes("read_plus = api.reader"));
			client = await fixture("closures");
		}
		else if(name === "station") client = (await fixture("record"))
			.replace("lean_bridge/workshop", "lean_bridge/station").replace("LeanBridge::Workshop", "LeanBridge::Station");
		else client = box + await readFile(new URL("workers.rb", import.meta.url), "utf8");
		rows.push(await exerciseGem(release, name, async ({ test, source, rbs }) => {
			assert.ok(rbs.includes("interface _Host_Box"));
			assert.ok(rbs.includes("def level=: (::Integer) -> void"));
			assert.ok(rbs.includes("def new: (::Integer) -> _Host_Box"));
			assert.ok(rbs.includes("def self.bind_hosts: [T] (box: _Class_Box"));
			if(route === "reviewed") for(const text of [source, rbs]) assert.ok(text.includes(help));
			if(name === "workshop") assert.ok(rbs.includes("def self.reader: (_Host_Box captured) -> LeanClosure[::Integer, ::Integer]"));
			if(name === "station") assert.ok(rbs.includes("attr_reader active_meter: _Host_Box"));
			if(name === "workers") assert.ok(rbs.includes("| (_Host_Box b) { (_Host_Box) -> _Host_Box } -> Task[_Host_Box]"));
			const output = await test(example);
			assert.equal(output, expected);
			const checked = await test(client);
			assert.match(checked, name === "workshop" ? /rebind; live=0$/u : name === "station" ? /alias and lifetime$/u : /^ok$/u);
			return { name, route, method, output, checked
				, guideSha256: sha256(example), clientSha256: sha256(client) };
		}));
	}
}
console.log(JSON.stringify(rows, null, 2));
