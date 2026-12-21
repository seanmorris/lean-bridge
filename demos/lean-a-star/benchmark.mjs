/**
 * Compare compiled Lean A* with an independent typed-array JavaScript heap A*.
 *
 * @file
 */

import { runPairedBenchmarks } from "../shared/node-benchmark.mjs";
import { createBenchmark } from "./benchmark-workload.mjs";

const cases = [
	{ width: 36, height: 28, maxMedianMs: 3, maxRatio: 10 }
	, { width: 48, height: 36, maxMedianMs: 6, maxRatio: 10 }
];
await runPairedBenchmarks(cases, createBenchmark, (b, result) => `${b.vertexCount} vertices / ${b.edgeCount} edges, ${result.expanded.length} expanded`);
