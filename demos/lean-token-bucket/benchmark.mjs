/**
 * Compare compiled Lean token-bucket traces with matched numeric JavaScript output.
 *
 * @file
 */

import { runPairedBenchmarks } from "../shared/node-benchmark.mjs";
import { createBenchmark } from "./benchmark-workload.mjs";

const cases = [
	{ operationCount: 1024, maxMedianMs: .35, maxRatio: 12 }
	, { operationCount: 4096, maxMedianMs: 1.5, maxRatio: 12 }
];
await runPairedBenchmarks(cases, createBenchmark, b => `${b.operationCount} requests, ${b.allowedCount} allowed`, 25);
