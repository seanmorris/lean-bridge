/** @file Verify recorded validation measurements and their workload identities. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { sha256 } from "../../../../src/capsule/node.mjs";

const read = path => readFileSync(new URL(path, import.meta.url));
const report = JSON.parse(read("measurements.json"));
const installed = JSON.parse(read("../node-evidence.json"));
const workloads = ["width", "reuse", "reversed", "callback", "badReply", "badFallback"];
const sample = values => {
	assert.equal(values.samplesNs.length, 24);
	for(const ns of values.samplesNs) assert.ok(Number.isSafeInteger(ns) && ns > 0);
	const sorted = values.samplesNs.toSorted((a, b) => a - b);
	assert.equal(values.medianNs, sorted[11]);
	assert.equal(values.p95Ns, sorted[22]);
};

const check = (name, audit, mode) => {
	const { handles, identities, frames, components, ready } = audit.after;
	assert.deepEqual([handles, identities, frames, components, ready], [0, 0, 0, 1, 0]);
	assert.ok(audit.allocations > 0 && audit.bytes >= audit.allocations);
	assert.equal(audit.allocations, audit.frees);
	const resource = ["borrow", "transfer"].includes(name);
	const rejectedBeforeCall = mode === "checked" && ["badFallback", "reversed"].includes(name);
	const checks = mode === "checked" && name !== "reuse" ? 1 : 0;
	assert.equal(audit.validations, 32 * checks);
	assert.equal(audit.operations, 32 * (resource ? 3 : rejectedBeforeCall ? 0 : 1));
};

test("benchmark uses the reviewed scripts and all four app configurations", () => {
	assert.equal(report.kind, "installed-validation");
	assert.equal(report.schemaVersion, 1);
	for(const name of ["benchmark.mjs", "cases.mjs", "observe.mjs", "run.mjs"])
		assert.equal(report.sources[name], sha256(read(name)));
	assert.deepEqual(report.routes.map(r => r.route + "/" + r.ownership), [
		"ordinary/borrow", "ordinary/transfer", "reviewed/borrow", "reviewed/transfer"
	]);
});

for(const app of report.routes)
{
	const { route, ownership, timing, audit } = app;
	test(route + "/" + ownership + " shares one runtime and measures matched calls", () => {
		const components = ["intervals", "callbacksubtypes", "@owned/" + ownership];
		assert.deepEqual(Object.keys(app.receipts), components);
		assert.equal(app.archives.length, 4);
		assert.equal(app.archives.find(a => a.name === "@lean-bridge/runtime").sha256, installed.runtimeSha256);
		for(const name of components)
		{
			const entry = installed.evidence.find(r => r.route === route && r.coordinate === name);
			assert.equal(app.archives.find(a => a.name === name).sha256, entry.componentSha256);
			assert.match(app.receipts[name], /^[a-f0-9]{64}$/u);
		}
		for(const a of app.archives) assert.ok(Number.isSafeInteger(a.bytes) && a.bytes > 0);
		assert.deepEqual(Object.keys(timing.importsMs), components.flatMap(name => [name, name + "/checked"]));
		for(const ms of Object.values(timing.importsMs)) assert.ok(ms > 0);
		for(const stage of [timing.before, timing.loaded, timing.finished, timing.settled])
			assert.ok(stage.rss > 0 && stage.heapUsed > 0 && stage.external > 0);
		assert.deepEqual([timing.warmup, timing.samples, audit.iterations], [256, 24, 32]);
		assert.deepEqual(Object.keys(timing.cases), [...workloads, ownership]);
		assert.deepEqual(Object.keys(audit.cases), [...workloads, ownership]);
		for(const name of [...workloads, ownership])
		{
			assert.equal(timing.cases[name].iterations, name === ownership ? 128 : 512);
			for(const mode of ["ordinary", "checked"])
			{
				const group = timing.cases[name][mode];
				sample(group.wall);
				sample(group.cpu);
				check(name, audit.cases[name][mode], mode);
			}
		}
		assert.equal(audit.closed.ready, 1);
		assert.equal(audit.closed.components, 0);
		assert.equal(audit.closed.handles + audit.closed.identities + audit.closed.frames, 0);
	});
}

test("the example table uses the default authoring route and the recorded units", () => {
	const rows = read("README.md").toString().split("\n").filter(line => line.startsWith("| ")).slice(2);
	const order = [...workloads, "borrow", "transfer"];
	assert.equal(rows.length, order.length);
	for(const [index, name] of order.entries())
	{
		const app = report.routes[name === "transfer" ? 1 : 0];
		const modes = ["ordinary", "checked"];
		const cells = modes.flatMap(mode => ["wall", "cpu"].map(clock => {
			const group = app.timing.cases[name][mode][clock];
			return [group.medianNs, group.p95Ns].map(ns => (ns / 1000).toFixed(1)).join(" / ");
		}));
		const counts = modes.map(mode => app.audit.cases[name][mode].allocations / app.audit.iterations);
		assert.deepEqual(rows[index].split("|").slice(2, -1).map(s => s.trim()), [...cells, counts.join(" → ")]);
	}
});

test("the diagnostic checks catch leaks, lost checks, and extra dispatches", () => {
	const record = report.routes[0].audit.cases.width.checked;
	for(const change of [
		{ after: { ...record.after, identities: 1 } }, { frees: record.frees - 1 }
		, { validations: 0 }, { operations: record.operations + 1 }
	])
		assert.throws(() => check("width", { ...record, ...change }, "checked"), assert.AssertionError);
});
