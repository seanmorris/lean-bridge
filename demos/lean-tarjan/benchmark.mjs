/**
 * Benchmark compiled Lean Tarjan against a typed-array JavaScript Tarjan baseline.
 *
 * @file
 */

import { runPairedBenchmarks } from "../shared/node-benchmark.mjs";
import { createBenchmark } from "./benchmark-workload.mjs";

const cases = [
	{ vertexCount: 1024, blockSize: 8, maxMedianMs: 3, maxRatio: 12 }
	, { vertexCount: 2560, blockSize: 16, maxMedianMs: 7, maxRatio: 12 }
];
await runPairedBenchmarks(cases, createBenchmark, (b, result) => `${b.vertexCount} vertices / ${b.edgeCount} edges, ${result.componentCount} components`);
