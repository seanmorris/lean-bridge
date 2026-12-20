/**
 * Measure complete prepared shortest-edit scripts against optimized JavaScript Myers.
 *
 * @file
 */

import { measurePairedBenchmark } from "../shared/node-benchmark.mjs";
import { createBenchmark } from "./benchmark-workload.mjs";

const enforce = process.argv.includes("--assert") || process.argv.includes("--check");
for(const configuration of [
	{ length: 384, repeated: false, maxMedianMs: .2, maxRatio: 20 }
	, { length: 1024, repeated: true, maxMedianMs: .4, maxRatio: 25 }
	, { length: 128, reordered: true, maxMedianMs: 2, maxRatio: 650 }
]){
	const benchmark = await createBenchmark(configuration);
	try
	{
		const { solve, javascript, check } = benchmark;
		const { left, right } = await measurePairedBenchmark(solve, javascript, { check });
		const median = left.medianMs;
		const ratio = median / right.medianMs;
		process.stdout.write(`${benchmark.beforeLength} → ${benchmark.afterLength} tokens, ${benchmark.distance} edits: `
			+ `Lean ${median.toFixed(3)} ms, JS ${right.medianMs.toFixed(3)} ms, `
			+ `${ratio.toFixed(1)}x, Lean p95 ${left.p95Ms.toFixed(3)} ms\n`);
		if(enforce && (!Number.isFinite(ratio) || median > configuration.maxMedianMs || ratio > configuration.maxRatio))
		{
			console.error(`Myers exceeded ${configuration.maxMedianMs} ms / ${configuration.maxRatio}x budget`);
			process.exitCode = 1;
		}
	}
	finally
	{ benchmark.dispose(); }
}
