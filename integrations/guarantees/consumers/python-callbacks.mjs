/** @file Install ordinary and reviewed wheels to check the published Python callbacks. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { exerciseWheel } from "./pypi.mjs";

const guide = (await readFile("docs/consume/python.md", "utf8"))
	.split("### Find out why a callback failed\n")[1].split("\n### ")[0];
const examples = guide.split("```python\n").slice(1).map(block => block.split("```")[0]);
assert.equal(examples.length, 2);
const reports = [];
for(const route of process.argv[3] ? [process.argv[3]] : ["ordinary", "reviewed"])
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	const release = resolve(process.argv[2], route, "callbacksubtypes", "release");
	const keyword = route === "ordinary" ? "callback" : "handler";
	reports.push(await exerciseWheel(release, "callbacksubtypes", async ({ test, reject, source, stub }) => {
		for(const code of [source, stub])
		{
			assert.ok(code.includes("def call_host(" + keyword + ": "));
			assert.ok(code.includes("Lean: CallbackSubtypes.callHost (CallbackSubtypes.lean:"));
			assert.ok(code.includes("Use with_recovery."));
			assert.ok(code.includes("Call the returned function on this thread."));
		}
		const output = [];
		for(const example of examples) output.push(await test(example));
		assert.deepEqual(output, ["validation.callback.recovery ('recovery',)\n2", "validation.closure.argument 0\n3"]);
		const client = (await readFile(new URL("callbacks.py", import.meta.url), "utf8"))
			.replaceAll("HOST_KEYWORD", keyword);
		assert.equal(await test(client, false), "ok");
		const baseline = await readFile("tests/fixtures/callback-subtype-consumers/python.py", "utf8");
		const ordinary = await test(baseline, false);
		assert.match(ordinary, /^callback-subtype-language-ok:[1-9]\d*$/u);
		await reject("from lean_callbacksubtypes import checked\nchecked.CallHostInput.create(lambda n: n)\n"
			+ "checked.MakeClosureInput.create(seed='invalid')", [/incompatible type .*Callable/u, /incompatible type "str"/u]);
		return {
			route, keyword, output, ordinary
			, guideSha256: examples.map(code => sha256(code))
			, clientSha256: sha256(client)
			, baselineSha256: sha256(baseline)
		};
	}));
}
console.log(JSON.stringify(reports, null, 2));
