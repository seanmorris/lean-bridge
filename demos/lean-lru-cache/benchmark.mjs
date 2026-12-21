/**
 * Prewarmed LRU trace timings against an independent JavaScript Map cache.
 *
 * @file
 */

import { runPairedBenchmarks } from "../shared/node-benchmark.mjs";
import { createBenchmark } from "./benchmark-workload.mjs";

const cases = [
	{ capacity: 8, kind: "mixed", maxMedianMs: 6, maxRatio: 20 }
	, { capacity: 32, kind: "mixed", maxMedianMs: 10, maxRatio: 25 }
	, { capacity: 128, kind: "scan", maxMedianMs: 30, maxRatio: 50 }
	, { capacity: 128, kind: "mru", maxMedianMs: 4, maxRatio: 10 }
];
await runPairedBenchmarks(cases, createBenchmark, b => `${b.kind}, capacity ${b.capacity}, ${b.count} operations`);
