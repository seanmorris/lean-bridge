/**
 * Validate raw observations and report medians without using performance
 * thresholds as correctness gates. Timings vary between runs.
 *
 * @file
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { canonical, digest } from "../../m3/common.mjs";

const source = process.argv[2] ?? "evidence";
const read = file => JSON.parse(readFileSync(file));
const hash = v => digest(canonical(v));
const modes = ["preserved", "projected"];
const names = ["tree", "outline", "entries", "nested", "tree", "outline", "repeated", "both"];
const median = xs => {
	const ordered = xs.toSorted((a, b) => a - b);
	assert.ok(ordered.every(n => Number.isFinite(n) && n > 0));
	return (ordered[Math.floor(xs.length / 2)] + ordered[Math.floor((xs.length - 1) / 2)]) / 2;
};
const us = xs => (median(xs) / 1000).toFixed(1);
const payload = r => ({
	receipts: r.receipts, errors: r.errors, pairs: r.directPairs
	, stats: r.cases.map(c => c.stats) });
const lines = [
	"# Paired Node conversion results", ""
	, "Time columns give medians in microseconds. Each pair shows preserved then projected. The last two columns show the median change in public call time within matched pairs for each batch. A positive change means slower calls."
];
for(const route of ["ordinary", "reviewed"])
{
	const pin = read("../../m4/evidence/" + route + "/release.json").bundle;
	const runs = ["first", "second"].map(batch => {
		const file = batch + "-" + route + ".json";
		const r = read(join(source, file));
		assert.equal(r.route, route);
		assert.equal(r.batch, batch);
		assert.equal(r.node, process.version);
		assert.equal(r.refused.length, 16);
		assert.equal(new Set(r.refused).size, 16);
		assert.equal(r.errors.length, 9);
		assert.deepEqual(r.cases.map(c => c.name), names);
		assert.equal(r.directPairs, r.cases[2].stats.preserved.outputHash);
		for(const mode of modes)
		{
			const { digest: sha, physical: p, check } = r.receipts[mode];
			assert.equal(sha, hash(p));
			assert.equal(p.mode, mode);
			assert.equal(p.component, pin.identity);
			assert.equal(p.table, pin.table);
			assert.equal(p.signature, pin.contract.signature);
			assert.equal(p.layout, pin.contract.layout);
			assert.deepEqual(p.frame, pin.contract.scheme);
			assert.equal(p.inventory["internal/runner"], pin.runtime.node);
			assert.equal(Object.keys(p.sites).length, mode === "projected" ? 6 : 0);
			assert.equal(check.checks, 821);
			assert.equal(check.rejected, 89);
			assert.equal(r.timings[mode].planNs.length, 11);
			assert.equal(r.timings[mode].compileNs.length, 11);
		}
		for(const { stats, samples } of r.cases)
		{
			const { outputFieldArrays: before, ...control } = stats.preserved;
			const { outputFieldArrays: after, ...candidate } = stats.projected;
			assert.deepEqual(control, candidate);
			assert.equal(control.inputBytes, control.outputBytes + 72);
			assert.ok(before >= after && after >= 0);
			for(const mode of modes) assert.equal(samples[mode].length, 10);
		}
		if(process.argv[3]) assert.deepEqual(payload(r), payload(read(join(process.argv[3], file))));
		return r;
	});
	assert.deepEqual(payload(runs[0]), payload(runs[1]));
	const pair = fn => modes.map(fn).join(" / ");
	const summary = k => pair(m => us(runs.flatMap(r => r.timings[m][k])));
	lines.push("", "## " + route, ""
		, "Runtime bytes " + pair(m => runs[0].receipts[m].runtimeBytes)
		, "", "Plan generation " + summary("planNs") + " µs"
		, "", "V8 module compilation " + summary("compileNs") + " µs", ""
		, "| Shape | Call | Encode | Decode | Batch 1 | Batch 2 |"
		, "| --- | ---: | ---: | ---: | ---: | ---: |");
	for(const [i, c] of runs[0].cases.entries())
	{
		const times = runs.map(r => r.cases[i].samples);
		const timing = k => pair(m => us(times.flatMap(t => t[m].map(x => x[k]))));
		const change = times.map(t => {
			const ratio = median(t.projected.map((v, j) => v.wallNs / t.preserved[j].wallNs));
			return (100 * (ratio - 1)).toFixed(1) + "%";
		});
		lines.push("| " + [c.label, timing("wallNs"), timing("encodeNs"), timing("decodeNs"), ...change].join(" | ") + " |");
	}
	lines.push("", "| Shape | Input / output bytes | Visits in / out | Input buffers | Output containers | Field arrays before / after |"
		, "| --- | ---: | ---: | ---: | ---: | ---: |");
	for(const { label, stats } of runs[0].cases)
	{
		const s = stats.preserved;
		const fields = [
			label, s.inputBytes + " / " + s.outputBytes
			, s.inputVisits + " / " + s.outputVisits
			, s.inputBuffers, s.outputContainers, pair(m => stats[m].outputFieldArrays)
		];
		lines.push("| " + fields.join(" | ") + " |");
	}
}
console.log(lines.join("\n"));
