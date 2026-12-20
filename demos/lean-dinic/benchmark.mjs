/**
 * Guard prepared max-flow latency and matched JavaScript relative cost.
 *
 * @file
 */

import { measurePairedBenchmark } from "../shared/node-benchmark.mjs";
import { createBenchmark } from "./benchmark-workload.mjs";

const enforce = process.argv.includes("--assert") || process.argv.includes("--check");
for(const configuration of [
	{ layers: 16, width: 8, maxMedianMs: 1.75, maxRatio: 8 }
	, { layers: 24, width: 16, maxMedianMs: 7, maxRatio: 8 }
]){
	const benchmark = await createBenchmark(configuration);
	try
	{
		const { solve, javascript, check } = benchmark;
		const { left, right } = await measurePairedBenchmark(solve, javascript, { check });
		const median = left.medianMs;
		const ratio = median / right.medianMs;
		process.stdout.write(`${benchmark.vertexCount} vertices / ${benchmark.edgeCount} edges: `
			+ `Lean ${median.toFixed(3)} ms, JS ${right.medianMs.toFixed(3)} ms, `
			+ `${ratio.toFixed(1)}x, Lean p95 ${left.p95Ms.toFixed(3)} ms\n`);
		if(enforce && (!Number.isFinite(ratio) || median > configuration.maxMedianMs || ratio > configuration.maxRatio))
		{
			console.error(`Dinic exceeded ${configuration.maxMedianMs} ms / ${configuration.maxRatio}x budget`);
			process.exitCode = 1;
		}
	}
	finally
	{ benchmark.dispose(); }
}
