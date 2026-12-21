/** @file Exercise the specialized browser package on the same policies as installed clients. */
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import * as api from "./runtime.mjs";
import { verifyVectors } from "./verify-vectors.mjs";
import { createBenchmark, reference } from "./benchmark-workload.mjs";

test("common policy vectors", () => {
	assert.equal(verifyVectors(api), 18);
});

test("the installed results identify this policy, proof, and all consumers", () => {
	const read = file => readFileSync(new URL(file, import.meta.url));
	const hash = file => createHash("sha256").update(read(file)).digest("hex");
	const record = JSON.parse(read("installed.json"));
	for(const [file, digest] of Object.entries(record.source)) assert.equal(hash(file), digest);
	assert.deepEqual(record.proof, JSON.parse(read("runtime/proof-audit.json")));
	for(const [file, info] of Object.entries(record.proof.sourceFiles)) assert.equal(hash(file), info.sha256);
	assert.equal(record.builds[0].receiptSha256, JSON.parse(read("runtime/package-info.json")).receipt);
	const packages = record.builds.flatMap(b => b.packages.map(p => p.name));
	assert.deepEqual(packages.sort(), [
		"@lean-bridge/runtime", "@lean-gallery/policy"
		, "lean-gallery-policy"
	]);
	assert.equal(hash("vectors.json"), record.vectors);


	for(const [name, file] of Object.entries({ npm: "verify-vectors.mjs", Python: "consumer.py" }))
	{
		assert.equal(hash(file), record.consumers[name].test);
		assert.equal(record.consumers[name].count, JSON.parse(read("vectors.json")).length);
	}
});

test("benchmark checks both implementations", () => {
	const benchmark = createBenchmark();
	benchmark.sample(0);
	benchmark.sample(1);
});

test("all directed graphs on three roles with all assignment subsets", () => {
	const rules = [true, false, true].map((grant, role) => ({ role, grant, action: 1 }));
	const edges = Array.from({ length: 9 }, (_, i) => ({ child: i % 3, parent: Math.floor(i / 3) }));
	for(let mask = 0; mask < 512; mask++)
	{
		const links = edges.filter((_, i) => mask & (1 << i));
		for(let bits = 0; bits < 8; bits++)
		{
			const assigned = [0, 1, 2].filter(i => bits & (1 << i));
			const model = { graph: { count: 3, links, assigned }, rules };
			assert.deepEqual(api.evaluate(model, 1), { ok: reference(model, 1) });
		}
	}
});

test("size limits are inclusive and non-UInt32 IDs fail at the boundary", () => {
	const graph = { count: 1, assigned: Array(64).fill(0), links: Array(128).fill({ child: 0, parent: 0 }) };
	const model = { graph, rules: Array(256).fill({ role: 0, action: 0, grant: true }) };
	assert.equal(api.evaluate(model, 0).ok.verdict.kind, "allowed");
	for(const list of [graph.assigned, graph.links, model.rules])
	{
		list.push(list[0]);
		assert.deepEqual(api.evaluate(model, 0), { error: "policy.invalid" });
		list.pop();
	}
	for(const action of [-1, 1.5, 2 ** 32]) assert.throws(() => api.evaluate(model, action));
});
