/** @file Exercise the full and diagnostic partitions without a runner. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { lanes, selection, shards } from "../../scripts/ci-selection.mjs";

const dispatch = "workflow_dispatch";
const choices = source => [...source.matchAll(/^ {10}- '([\w-]+)'$/gmu)].map(m => m[1]);
const core = await readFile(".github/workflows/quality.yml", "utf8");
const matrix = await readFile(".github/workflows/consumer-matrix.yml", "utf8");

test("only manual dispatch narrows a complete partition", () => {
	for(const [kind, source, values] of [["core", core, shards.map(String)], ["consumer", matrix, Object.values(lanes).flat()]])
	{
		assert.deepEqual(choices(source.split("\npermissions:")[0]), values);
		assert.match(source, /default: full\n +options:\n +- full/u);
		assert.match(source, /group: .*format\('-diagnostic-\{0\}'/u);
		const full = selection(kind, dispatch, "full");
		assert.deepEqual(selection(kind, dispatch), full);
		assert.throws(() => selection(kind, dispatch, "unknown"));
		for(const value of values)
		{
			for(const event of ["push", "pull_request"])
				assert.deepEqual(selection(kind, event, value), full);
			const filter = selection(kind, dispatch, value);
			if(kind === "core")
				assert.deepEqual(shards.filter(n => !filter.exclude.some(e => e.shard === n)), [Number(value)]);
			else
			{
				for(const family of ["native", "managed"])
				{
					const profiles = lanes[family + "-consumers"];
					assert.deepEqual(profiles.filter(id => !filter[family].some(e => e.profile === id)), profiles.filter(id => id === value));
				}
				assert.deepEqual(filter.labels, full.labels.filter(label => label.profile === value));
			}
		}
	}
	assert.deepEqual(selection("consumer", dispatch, "full"), {
		native: [], managed: []
		, labels: [
			{ profile: "c-family", consumers: "c cpp" }
			, { profile: "python", consumers: "python" }
			, { profile: "rust", consumers: "rust" }
		]
	});
	assert.ok(core.includes("exclude: ${{ fromJSON(needs.static.outputs.exclude) }}"));
	assert.ok(core.includes("if: always() && (github.event_name != 'workflow_dispatch' || inputs.shard == 'full' || !inputs.shard)"));
});

test("each consumer selector runs only its profile and authentication, never aggregate gates", () => {
	const jobs = matrix.split("\njobs:\n")[1].trimEnd().split(/^ {2}(?=[\w-]+:$)/mu).filter(Boolean);
	const full = "github.event_name != 'workflow_dispatch' || inputs.lane == 'full' || !inputs.lane";
	for(const job of jobs)
	{
		const id = job.split(":")[0];
		const guard = /^ {4}if: (.*)$/mu.exec(job)?.[1];
		if(id === "type-surface-authentication" || /^ {4}needs: (?:callback-runtime|\[type-surface-authentication, (?:php-wasm-runtime|projection-runtime)\])$/mu.test(job))
			assert.equal(guard, undefined, id);
		else if(["support-summary", "optional-parameter-matrix", "php-wasm-observations", "wasi-consumer-finalize"].includes(id))
		{
			assert.equal(guard, "always() && (" + full + ")", id);
			assert.ok(job.includes("Diagnostic only (no " + id + ")"));
		}
		else assert.equal(guard, full + (lanes[id] ?? []).map(p => " || inputs.lane == '" + p + "'").join(""), id);
	}
	for(const id of Object.keys(lanes))
		assert.match(jobs.find(job => job.startsWith(id + ":")), /^ {4}needs: type-surface-authentication$/mu);
	for(const name of ["native", "managed", "labels"])
		assert.ok(matrix.includes("fromJSON(needs.type-surface-authentication.outputs." + name + ")"));
	for(const family of ["native", "managed"])
	{
		const job = jobs.find(item => item.startsWith(family + "-consumers:"));
		assert.ok(job.includes("LEAN_BRIDGE_CI_FAMILY: " + family + "\n"));
		assert.ok(job.includes("LEAN_BRIDGE_CI_PROFILE: ${{ matrix.profile }}"));
		assert.ok(job.includes("LEAN_BRIDGE_CI_FOCUSED: ${{ github.event_name == 'workflow_dispatch' && inputs.lane && inputs.lane != 'full' }}"));
		assert.equal(job.split("run: node scripts/consumer-ci.mjs baseline\n").length, 2);
	}
	assert.ok(matrix.includes("LEAN_BRIDGE_PYTHON_WORKERS: ${{ github.event_name == 'workflow_dispatch' && inputs.lane == 'python' && inputs.pair_python && '2' || '1' }}"));
	assert.ok(matrix.includes("summary --baselines shared"));
});
