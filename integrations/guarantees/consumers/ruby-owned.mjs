/** @file Exercise non-consuming checks in installed Ruby ownership packages. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { exerciseGem } from "./rubygems.mjs";

const guide = await readFile("docs/consume/ruby.md", "utf8");
const client = await readFile(new URL("tickets.rb", import.meta.url), "utf8");
const rows = [];
for(const route of process.argv[3] ? [process.argv[3]] : ["ordinary", "reviewed"])
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	for(const name of process.argv[4] ? [process.argv[4]] : ["borrow", "transfer"])
	{
		assert.ok(["borrow", "transfer"].includes(name));
		const borrow = name === "borrow";
		const parameter = route === "ordinary" ? "ticket" : borrow ? "owner0" : "arg0";
		const title = borrow ? "Can I transfer a borrowed ticket?" : "Check before transferring a ticket";
		const example = guide.split("#### " + title + "\n")[1].split("\x60\x60\x60ruby\n")[1].split("\x60\x60\x60")[0];
		const release = resolve(process.argv[2], route, name, "release");
		rows.push(await exerciseGem(release, name, async ({ test, rbs, source, read }) => {
			assert.ok((await read("README.md")).includes("without moving a resource"));
			const type = borrow ? "Value[Ticket]" : "Ticket";
			for(const code of [source, rbs])
			{
				assert.ok(code.includes("Lean: Owned.retainTicket (Owned.lean:"));
				assert.ok(code.includes(borrow ? "Keep " + parameter + " open" : "Transfer " + parameter + " when Lean"));
			}
			const [api, checks] = rbs.split("    module InputChecks\n");
			const signature = `def self.retain_ticket: (${type} ${parameter}) -> `;
			assert.ok(api.includes(signature + type) && checks.includes(signature + "nil"));
			const methods = [...checks.matchAll(/^ {6}def self\.(\w+): (.+) -> nil$/gmu)];
			assert.equal(methods.length, borrow ? 26 : 25);
			for(const [, method, args] of methods) assert.ok(api.includes(`def self.${method}: ${args} -> `));
			const names = await test(`require "lean_bridge/owned_aggregates"
api = LeanBridge::OwnedAggregates
checks = api::InputChecks
raise unless api.method(:retain_ticket).parameters == [[:req, :${parameter}]]
checks.singleton_methods(false).sort.each do |name|
  raise unless checks.method(name).parameters == api.method(name).parameters
  puts name
end`);
			assert.deepEqual(names.split("\n"), methods.map(m => m[1]).sort());
			const output = await test(example);
			assert.equal(output, borrow ? "A view cannot transfer its owner.\n42" : "42\n42\ntrue");
			assert.equal(await test(client), "ok");
			return {
				name, route, parameter, checks: methods.length, output
				, guideSha256: sha256(example), clientSha256: sha256(client)
			};
		}));
	}
}
console.log(JSON.stringify(rows, null, 2));
