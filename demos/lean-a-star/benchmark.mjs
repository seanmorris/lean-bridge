/**
 * Compare compiled Lean A* with an independent typed-array JavaScript heap A*.
 *
 * @file
 */

import { measurePairedBenchmark } from "../shared/node-benchmark.mjs";
import { createBenchmark } from "./benchmark-workload.mjs";

const enforce = process.argv.includes("--assert");
for(const configuration of [
	{ width: 36, height: 28, maxMedianMs: 3, maxRatio: 10 }
	, { width: 48, height: 36, maxMedianMs: 6, maxRatio: 10 }
]){
	const benchmark = await createBenchmark(configuration);
	try
	{
		const { solve, javascript, check } = benchmark;
		const { left, right } = await measurePairedBenchmark(solve, javascript, { check });
		const median = left.medianMs;
		const ratio = median / right.medianMs;
		process.stdout.write(`${benchmark.vertexCount} vertices / ${benchmark.edgeCount} edges, `
			+ `${solve().expanded.length} expanded: Lean ${median.toFixed(2)} ms, `
			+ `JS ${right.medianMs.toFixed(2)} ms, ${ratio.toFixed(1)}x, Lean p95 ${left.p95Ms.toFixed(2)} ms\n`);
		if(enforce && (!Number.isFinite(ratio) || median > configuration.maxMedianMs || ratio > configuration.maxRatio))
		{
			console.error(`A* exceeded ${configuration.maxMedianMs} ms / ${configuration.maxRatio}x budget`);
			process.exitCode = 1;
		}
	}
	finally
	{ benchmark.dispose(); }
}
