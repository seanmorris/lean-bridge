/**
 * Guard prepared max-flow latency and matched JavaScript relative cost.
 *
 * @file
 */

import { runPairedBenchmarks } from "../shared/node-benchmark.mjs";
import { createBenchmark } from "./benchmark-workload.mjs";

const cases = [
	{ layers: 16, width: 8, maxMedianMs: 1.75, maxRatio: 8 }
	, { layers: 24, width: 16, maxMedianMs: 7, maxRatio: 8 }
];
await runPairedBenchmarks(cases, createBenchmark, b => `${b.vertexCount} vertices / ${b.edgeCount} edges`);
