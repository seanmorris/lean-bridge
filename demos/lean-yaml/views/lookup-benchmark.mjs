/** @file Time individual reads on fresh mappings in an installed YAML View consumer. */
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import api from "@lean-bridge/yaml-views";
import { yamlViews } from "./api.mjs";

const views = yamlViews(api);
const rounds = 13, warmups = 4, batch = 8;
const sizes = [1, 128, 512];
const cases = sizes.map(size => ({
	size
	, input: Array.from({ length: size }, (_, i) => "k" + i + ": " + i + "\n").join("")
	, samplesUs: {}
}));

// The first read includes validation and indexing. Distinct reads each ask
// for a new child. Keep parsing, snapshots, assertions and disposal outside.
const run = ({ size, input, samplesUs }, save) => {
	const root = views.parse(input);
	const measure = (name, count, read) => {
		let value;
		const start = performance.now();
		for(let i = 0; i < count; i++) value = read(i);
		const us = (performance.now() - start) * 1000 / count;
		if(save) (samplesUs[name] ??= []).push(us);
		return value;
	};
	try
	{
		const doc = root.unwrap().at(0), key = "k" + (size - 1);
		const first = measure("first", 1, () => doc.get(key));
		const repeated = measure("repeat", batch, () => doc.get(key));
		if(size > batch)
		{
			const keys = Array.from({ length: batch }, (_, i) => "k" + Math.floor(i * size / batch));
			const other = measure("distinct", batch, i => doc.get(keys[i]));
			assert.equal(other.snapshot().n, BigInt(Math.floor((batch - 1) * size / batch)));
		}
		assert.equal(measure("miss", 1, () => doc.get("absent")), undefined);
		assert.equal(measure("repeatMiss", batch, () => doc.get("absent")), undefined);
		const item = doc.at(0);
		const indexed = measure("repeatAt", batch, () => doc.at(0));
		assert.equal(first.snapshot().n, BigInt(size - 1));
		assert.equal(repeated.snapshot().n, BigInt(size - 1));
		assert.equal(item.snapshot().n, 0n);
		assert.equal(indexed.snapshot().n, 0n);
		assert.equal(doc.kind, "map");
		assert.equal(doc.size, size);
		assert.equal(measure("repeatKind", batch, () => doc.kind), "map");
		assert.equal(measure("repeatSize", batch, () => doc.size), size);
		assert.equal(measure("repeatScalar", batch, () => first.snapshot()).n, BigInt(size - 1));
	}
	finally
	{ root.dispose(); }
};

try
{
	for(let i = -warmups; i < rounds; i++)
		for(const entry of i % 2 ? cases.toReversed() : cases) run(entry, i >= 0);
	const results = cases.map(({ size, samplesUs }) => ({
		size, samplesUs
		, medianUs: Object.fromEntries(Object.entries(samplesUs)
			.map(([name, times]) => [name, times.toSorted((a, b) => a - b)[Math.floor(rounds / 2)]]))
	}));
	console.log(JSON.stringify({ node: process.version, rounds, warmups, batch, results }));
}
finally
{ assert.equal(api.close(), true); }
