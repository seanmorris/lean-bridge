/** @file Run typed guide examples and nested input checks on installed Python wheels. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { exerciseWheel } from "./pypi.mjs";

const guide = await readFile("docs/consume/python.md", "utf8");
const example = title => guide.split("### " + title + "\n")[1].split("```python\n")[1].split("```")[0];
const reports = [];
for(const route of process.argv[3] ? [process.argv[3]] : ["ordinary", "reviewed"])
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	for(const name of process.argv[4] ? [process.argv[4]] : ["mutualcheckedrecords", "recursive"])
	{
		assert.ok(["mutualcheckedrecords", "recursive"].includes(name));
		const recursive = name === "recursive";
		const release = resolve(process.argv[2], route, name, "release");
		const keyword = route === "ordinary" ? "value" : "value0";
		const snippet = example(recursive ? "Find a cycle in a tree" : "Check a rule inside a nested record");
		const file = recursive ? "trees.py" : "envelopes.py";
		const client = (await readFile(new URL(file, import.meta.url), "utf8")).replaceAll("INPUT_KEYWORD", keyword);
		reports.push(await exerciseWheel(release, name, async ({ test, reject, source, stub }) => {
			const operation = recursive ? "tree" : "first";
			for(const code of [source, stub])
			{
				assert.ok(code.includes("def " + operation + "(" + keyword + ": "));
				assert.ok(code.includes("The result is an independent copy."));
			}
			const output = await test(snippet);
			assert.equal(output, recursive ? "conversion ('children', 0)\n0"
				: "validation.fin ('next', 'value', 'more', 'packet', 'mode') 3\n41\n42");
			assert.equal(await test(client, false), "ok");
			const type = recursive ? "TreeInput" : "FirstInput";
			await reject("from lean_" + name + " import checked\nchecked." + type + ".create(1)", [/incompatible type "int"/u]);
			const row = { route, name, keyword, output, guideSha256: sha256(snippet), clientSha256: sha256(client) };
			if(!recursive) return row;
			const base = "tests/fixtures/structured-types/recursive-installed";
			const original = await readFile(base + ".py", "utf8");
			const typed = await readFile(base + "-typed.py", "utf8");
			assert.equal(await test(example("Recursive values")), "Depth: 2");
			await test(typed);
			const baseline = JSON.parse(await test(original, false));
			assert.equal(baseline.functions, 18);
			assert.equal(baseline.threadedCalls, 256);
			assert.ok(baseline.checks > 100 && baseline.rejected > 0);
			return { ...row, baseline, originalSha256: sha256(original), typedSha256: sha256(typed) };
		}));
	}
}
console.log(JSON.stringify(reports, null, 2));
