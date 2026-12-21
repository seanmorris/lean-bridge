/**
 * Guard complete sweep-and-prune latency against a typed-array JavaScript baseline.
 *
 * @file
 */

import { runPairedBenchmarks } from "../shared/node-benchmark.mjs";
import { createBenchmark } from "./benchmark-workload.mjs";

const cases = [
	{ count: 256, dimensions: 2, maxMedianMs: 1.75, maxRatio: 15 }
	, { count: 768, dimensions: 3, axis: 2, maxMedianMs: 7, maxRatio: 15 }
	, { count: 128, dimensions: 2, dense: true, maxMedianMs: 7, maxRatio: 20 }
];
await runPairedBenchmarks(cases, createBenchmark, b => `${b.count} boxes in ${b.dimensions}D, ${b.candidateCount} candidates / ${b.overlapCount} overlaps`);
