/** @file Measure the stages of checking an independent solver on a warm runtime. */
import assert from "node:assert/strict";
import { measureSyncBenchmark } from "../shared/browser-benchmark.mjs";
import { benchmarkEdges } from "./benchmark-workload.mjs";
import { propose } from "./reference.mjs";
import { check, graph, solve } from "./runtime.mjs";

const edges = benchmarkEdges();
const resident = graph(edges);
try
{
	const witness = propose(edges);
	const verify = ({ pairs, left, right }) => check({ graph: resident, pairs, left, right });
	// Different optimal assignments can tie. Require a checked witness from each search.
	const validateSearch = result => {
		assert.equal(result.pairs.length, witness.pairs.length);
		assert.deepEqual(verify(result), { ok: result.pairs });
	};
	const validateCheck = result => assert.deepEqual(result, { ok: witness.pairs });
	const phases = [
		["JS search + cover", () => propose(edges), validateSearch]
		, ["Graph upload + creation + disposal", () => graph(edges).dispose()]
		, ["Certificate transfer + Lean check + return", () => verify(witness), validateCheck]
		, ["JS search + cover + Lean check", () => verify(propose(edges)), validateCheck]
		, ["Lean search + cover + check + trace", () => solve({ graph: resident, initial: [] }).ok, validateSearch]
	];
	const times = new Map(phases.map(([label]) => [label, []]));
	for(let round = 0; round < 105; round++)
	{
		for(let i = 0; i < phases.length; i++)
		{
			const index = (round + i) % phases.length;
			const [label, operation, validate] = phases[index];
			const { milliseconds, result } = measureSyncBenchmark(operation, 4);
			validate?.(result);
			if(round >= 5) times.get(label).push(milliseconds);
		}
	}
	console.log("12 × 12 graph, %d options, %d pairs. 100 samples in ms.", edges.length, witness.pairs.length);
	console.table([...times].map(([phase, samples]) => {
		samples.sort((a, b) => a - b);
		return { phase, median: ((samples[49] + samples[50]) / 2).toFixed(4), p95: samples[94].toFixed(4) };
	}));
} finally
{
	resident.dispose();
}
