/**
 * Measure complete prepared shortest-edit scripts against optimized JavaScript Myers.
 *
 * @file
 */

import { runPairedBenchmarks } from "../shared/node-benchmark.mjs";
import { createBenchmark } from "./benchmark-workload.mjs";

const cases = [
	{ length: 384, repeated: false, maxMedianMs: .2, maxRatio: 20 }
	, { length: 1024, repeated: true, maxMedianMs: .4, maxRatio: 25 }
	, { length: 128, reordered: true, maxMedianMs: 2, maxRatio: 650 }
];
await runPairedBenchmarks(cases, createBenchmark, b => `${b.beforeLength} → ${b.afterLength} tokens, ${b.distance} edits`);
