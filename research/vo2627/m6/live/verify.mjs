/**
 * Reconcile deterministic checks and summarize all measured observations.
 *
 * @file
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { canonical, digest } from "../../m3/common.mjs";
import { policy } from "./admit.mjs";

const file = name => readFileSync(join(import.meta.dirname, name));
const median = values => {
	assert.equal(values.length, 10);
	const sorted = values.toSorted((a, b) => a - b);
	return ((sorted[4] + sorted[5]) / 2).toFixed(3);
};
const modes = ["copy", "snapshot", "children"];
const rows = [
	"# Installed Node timings", ""
	, "Each row shows medians in milliseconds for ten matched runs on the same 128-leaf input. Setup measures opening a session once in each batch. It is excluded from each per-root timing. The copy path launches its own process on every call. See [the measurement notes](README.md#measurement) for scope."
	, ""
	, "| Route | Batch | Setup | Leaves read | M5 copy | M6 snapshot | M6 individual reads |"
	, "| --- | ---: | ---: | ---: | ---: | ---: | ---: |"
];
const ids = new Set();
for(const route of ["ordinary", "reviewed"])
{
	const { release, expected } = policy(route);
	const base = "evidence/" + route + "/";
	const result = JSON.parse(file(base + "results.json"));
	assert.equal(canonical(release), file(base + "release.json").toString());
	assert.equal(result.request, digest(canonical(expected)));
	assert.equal(result.component, release.id);
	assert.equal(result.route, route);
	assert.ok(result.copyBeforeAndAfter);
	assert.equal(new Set(result.refused).size, 20);
	const [c, js, ts] = result.results;
	assert.deepEqual([c.host, js.host, ts.host], ["c", "js", "ts"]);
	assert.ok(c.checks > 2800 && c.rejected >= 330);
	assert.ok(js.checks >= 58 && js.rejected >= 46);
	assert.equal(js.worker, "closed");
	assert.equal(ts.expectedErrors, 8);
	assert.equal(ts.checks, 11);
	for(const { stats } of [js, ts])
	{
		assert.equal(stats.live + stats.owners + stats.allocations, 0);
		assert.ok(stats.snapshots > 0 && stats.passes > 0);
	}
	const { archives, approvals } = release;
	const runtime = archives.runtime.inventory["runtime.mjs"];
	assert.equal(runtime, digest(file("runtime.mjs")));
	for(const host of ["c", "node"])
	{
		const pin = approvals[host], inventory = archives[host].inventory;
		assert.equal(pin.version, 1);
		assert.equal(pin.kind, "vo-view-release");
		assert.equal(pin.request, result.request);
		assert.equal(pin.base, expected.base);
		assert.equal(pin.runtime, host === "c" ? inventory["include/views.h"] : runtime);
		assert.equal(pin.component, inventory[host === "c" ? "lib/views.o" : "session"]);
		assert.equal(pin.receipt, inventory["receipt.json"]);
		assert.equal(inventory["component.json"], release.id);
		assert.equal(inventory["request.json"], result.request);
		ids.add(pin.component);
	}
	ids.add(release.id);
	for(const batch of [1, 2])
	{
		const name = "batch" + batch + ".json";
		const bytes = process.argv[2] ? readFileSync(join(process.argv[2], route + "-" + name)) : file(base + name);
		const data = JSON.parse(bytes);
		assert.equal(data.batch, batch);
		assert.equal(data.samples.length, 20);
		assert.ok(data.setupMs > 0);
		assert.deepEqual(data.warmup.map(t => t.mode), modes);
		for(const size of [1, 128])
		{
			const times = { copy: [], snapshot: [], children: [] };
			for(const sample of data.samples.filter(s => s.reads === size))
			{
				assert.equal(sample.round, times.copy.length);
				assert.deepEqual(new Set(sample.times.map(t => t.mode)), new Set(modes));
				for(const { mode, ms, snapshots, live } of sample.times)
				{
					assert.ok(ms > 0 && Number.isFinite(ms));
					assert.equal(snapshots, mode === "copy" ? 0 : mode === "children" ? size : 1);
					assert.equal(live, 0);
					times[mode].push(ms);
				}
			}
			const fields = [route, batch, data.setupMs.toFixed(3), size, ...modes.map(k => median(times[k]))];
			rows.push("| " + fields.join(" | ") + " |");
		}
	}
}
assert.equal(ids.size, 6);
console.log(rows.join("\n"));
