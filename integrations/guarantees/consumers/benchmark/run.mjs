/** @file Run one application instance; never time calls through a diagnostic wrapper. */
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { setImmediate } from "node:timers/promises";
import { workloads } from "./cases.mjs";

const audit = process.argv[2] === "audit" ? await import("./observe.mjs") : null;
const modes = ["ordinary", "checked"];
const packages = {}, importsMs = {};
const memory = () => {
	globalThis.gc();
	const { rss, heapUsed, external } = process.memoryUsage();
	return { rss, heapUsed, external };
};
const before = memory();
const ownership = process.argv[4];
for(const pkg of ["intervals", "callbacksubtypes", "@owned/" + ownership])
{
	const name = pkg.split("/").at(-1);
	const api = packages[name] = {};
	for(const mode of modes)
	{
		const specifier = pkg + (mode === "checked" ? "/checked" : "");
		const start = performance.now();
		api[mode] = await import(specifier);
		importsMs[specifier] = performance.now() - start;
	}
}
const loaded = memory();
const suite = workloads(packages);
const cases = {};
const live = () => {
	const snapshot = audit.snapshot();
	assert.equal(snapshot.handles, 0);
	assert.equal(snapshot.identities, 0);
	assert.equal(snapshot.frames, 0);
	assert.equal(snapshot.components, 1);
	return snapshot;
};
const warmup = 256, samples = 24, auditIterations = 32;
const measure = (fn, iterations) => {
	const cpu = process.threadCpuUsage();
	const start = performance.now();
	for(let i = 0; i < iterations; ++i) fn();
	const wall = performance.now() - start;
	const { user, system } = process.threadCpuUsage(cpu);
	assert.ok(user + system > 0, "Batch shorter than CPU clock resolution");
	return {
		wall: Math.round(wall * 1e6 / iterations)
		, cpu: Math.round((user + system) * 1000 / iterations)
	};
};
const summarize = values => {
	const sorted = values.toSorted((a, b) => a - b);
	const percentile = p => sorted[Math.ceil(p * sorted.length) - 1];
	return { medianNs: percentile(0.5), p95Ns: percentile(0.95), samplesNs: values };
};

const initial = audit && live();
audit?.start();
for(const [name, task] of Object.entries(suite))
{
	const result = cases[name] = {};
	if(audit)
	{
		for(const mode of modes)
		{
			for(let i = 0; i < auditIterations; ++i) task[mode]();
			const counts = audit.take();
			assert.ok(counts.allocations > 0 && counts.bytes > 0);
			assert.equal(counts.allocations, counts.frees, name + " temporary buffers");
			const calls = mode === "ordinary" ? task.operations || 1 : task.operations;
			assert.equal(counts.operations, calls * auditIterations, name + "/" + mode + " dispatches");
			assert.equal(counts.validations, (mode === "ordinary" ? 0 : task.validations) * auditIterations, name + " checks");
			result[mode] = { ...counts, after: live() };
		}
		continue;
	}
	const values = { ordinary: [], checked: [] };
	const iterations = result.iterations = name === ownership ? 128 : 512;
	for(let i = 0; i < warmup; ++i)
	{
		task.ordinary();
		task.checked();
	}
	for(let i = 0; i < samples; ++i)
	{
		const order = i % 2 ? ["checked", "ordinary"] : modes;
		for(const mode of order) values[mode].push(measure(task[mode], iterations));
	}
	for(const mode of modes)
	{
		result[mode] = {
			wall: summarize(values[mode].map(s => s.wall))
			, cpu: summarize(values[mode].map(s => s.cpu))
		};
	}
}
const finished = memory();
assert.equal(packages[ownership].ordinary.close(), true);
const closed = audit?.snapshot();
// Weak references may keep disposed wrappers alive until this turn ends.
await setImmediate();
const settled = memory();
if(audit)
{
	assert.deepEqual(closed, { ...initial, components: 0, ready: 1, memoryBytes: closed.memoryBytes });
	console.log(JSON.stringify({ initial, iterations: auditIterations, cases, closed }));
}
else console.log(JSON.stringify({ importsMs, warmup, samples, before, loaded, finished, settled, cases }));
