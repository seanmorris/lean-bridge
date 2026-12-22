/** @file Exercise non-consuming input checks on installed ticket packages. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { exerciseWheel } from "./pypi.mjs";

const guide = await readFile("docs/consume/python.md", "utf8");
const reports = [];
for(const route of process.argv[3] ? [process.argv[3]] : ["ordinary", "reviewed"])
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	for(const name of process.argv[4] ? [process.argv[4]] : ["borrow", "transfer"])
	{
		assert.ok(["borrow", "transfer"].includes(name));
		const borrow = name === "borrow";
		const parameter = route === "ordinary" ? "ticket" : borrow ? "owner0" : "arg0";
		const base = guide.split("```python file=python/owned-" + name + "s.py\n")[1].split("```")[0];
		const section = guide.split(borrow ? "Why keep a separate ticket?" : "#### Check before transferring a ticket")[1];
		const extension = section.split("```python\n")[1].split("```")[0];
		const before = borrow ? "    assert view == owner" : "with retain_ticket(original)";
		assert.ok(base.includes(before) && extension.includes("input_checks."));
		const snippet = base.replace(before, extension + before);
		const release = resolve(process.argv[2], route, name, "release");
		reports.push(await exerciseWheel(release, name, async ({ test, reject, source, stub }) => {
			const count = stub.split("class input_checks:")[1].split("@staticmethod").length - 1;
			assert.equal(count, borrow ? 26 : 25);
			for(const code of [source, stub])
			{
				assert.ok(code.includes("Lean: Owned.retainTicket (Owned.lean:"));
				assert.ok(code.includes(borrow ? "Keep " + parameter + " open" : "Transfer " + parameter + " when Lean"));
			}
			const output = await test(snippet);
			assert.equal(output, borrow ? "A borrowed ticket cannot be transferred.\n42" : "42\ntransferred");
			const client = (await readFile(new URL("tickets.py", import.meta.url), "utf8"))
				.replaceAll("TICKET_KEYWORD", parameter)
				.replace("BORROW_MODE", borrow ? "True" : "False");
			assert.equal(await test(client, false), "ok");
			await reject("from lean_owned_aggregates import input_checks\ninput_checks.retain_ticket(42)", [/incompatible type "int"/u]);
			return {
				route, name, parameter, count, guideSha256: sha256(snippet)
				, clientSha256: sha256(client), output
			};
		}, "lean_owned_aggregates"));
	}
}
console.log(JSON.stringify(reports, null, 2));
