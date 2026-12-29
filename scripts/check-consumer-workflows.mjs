/** @file Run workflow assertions from consumer suites before toolchain provisioning. */
import assert from "node:assert/strict";
import { run } from "node:test";
import inventory from "../tests/fixtures/consumer-workflow-contracts.json" with { type: "json" };

// This snapshot separates workflow assertions from installed clients, compiler
// invocations, and history replay. Keep every test in its original suite too.
const files = [];
const pending = new Set();
for(const [file, { early }] of Object.entries(inventory))
{
	if(!early.length) continue;
	files.push(file);
	for(const name of early)
	{
		assert.ok(!pending.has(name), "Ambiguous workflow test " + name);
		pending.add(name);
	}
}
assert.ok(pending.size, "No consumer workflow assertions selected");
const count = pending.size;
const passed = new Set();
const testNamePatterns = [...pending].map(name => new RegExp("^" + name.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&") + "$", "u"));
const stream = run({ files, testNamePatterns, concurrency: 2 });
for await(const { type, data } of stream)
{
	if(type === "test:fail")
	{
		console.error(data.name, data.details.error);
		process.exitCode = 1;
	}
	if(type !== "test:pass") continue;
	// Some roots re-export the same helper. Count it once and still fail on any skipped or failed copy.
	if(passed.has(data.name) && !data.skip && !data.todo) continue;
	if(data.skip || data.todo || !pending.delete(data.name))
	{
		console.error("Skipped or unexpected consumer workflow assertion", data.name);
		process.exitCode = 1;
		continue;
	}
	passed.add(data.name);
	console.log("Passed", data.name);
}
assert.deepEqual([...pending], [], "Missing consumer workflow assertions");
console.log("Checked", count, "consumer workflow assertions in", files.length, "modules");
