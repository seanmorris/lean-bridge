/** @file Check installed recursive Ruby values, signatures, and the examples from the guide. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { exerciseGem } from "./rubygems.mjs";

const guide = await readFile("docs/consume/ruby.md", "utf8");
const example = title => guide.split("### " + title + "\n")[1].split("\x60\x60\x60ruby\n")[1].split("\x60\x60\x60")[0];
const rows = [];
for(const route of process.argv[3] ? [process.argv[3]] : ["ordinary", "reviewed"])
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	for(const name of process.argv[4] ? [process.argv[4]] : ["mutualcheckedrecords", "recursive"])
	{
		assert.ok(["mutualcheckedrecords", "recursive"].includes(name));
		const tree = name === "recursive";
		const release = resolve(process.argv[2], route, name, "release");
		const parameter = route === "ordinary" ? "value" : "value0";
		const snippet = example(tree ? "Find a cycle in a tree" : "Check a rule inside a nested record");
		const client = await readFile(new URL(tree ? "trees.rb" : "envelopes.rb", import.meta.url), "utf8");
		rows.push(await exerciseGem(release, name, async ({ test, source, rbs }) => {
			const fn = tree ? "tree" : "first", type = tree ? "Tree" : "Envelope";
			const input = tree ? "TreeInput" : "FirstInput";
			for(const text of [source, rbs]) assert.ok(text.includes("Use Checked::" + input));
			assert.ok(source.includes(`def ${fn}(${parameter})`));
			assert.ok(rbs.includes(`def self.${fn}: (${type} ${parameter})`));
			assert.ok(rbs.includes(`def self.try_create: (${type} ${parameter}) -> (${input} | Issue)`));
			const output = await test(snippet);
			assert.equal(output, tree ? '[:conversion, ["children", 0]]\n0'
				: '[["next", "value", "more", "packet", "mode"], "3"]\n41\n42');
			assert.equal(await test(client), "ok");
			const row = { name, route, parameter, output, guideSha256: sha256(snippet), clientSha256: sha256(client) };
			if(!tree) return row;
			assert.equal(await test(example("Recursive values")), "7");
			const sourceFile = await readFile("tests/fixtures/structured-types/recursive-ruby-installed.rb", "utf8");
			const baseline = JSON.parse(await test(sourceFile));
			assert.equal(baseline.functions, 18);
			assert.equal(baseline.threadedCalls, 256);
			assert.ok(baseline.checks > 150 && baseline.rejected > 60);
			return { ...row, baseline, baselineSha256: sha256(sourceFile) };
		}));
	}
}
console.log(JSON.stringify(rows, null, 2));
