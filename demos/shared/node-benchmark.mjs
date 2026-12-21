/**
 * Paired steady-state measurements for command-line demo benchmarks.
 *
 * @file
 */

import { setImmediate as yieldToRuntime } from "node:timers/promises";
import { measureSyncBenchmark } from "./browser-benchmark.mjs";

/**
 * Keep benchmark cases serial and independent, including preparation and disposal.
 * A failed case makes the CLI fail without hiding measurements for later inputs.
 *
 * @param cases Workload descriptions, in reporting order.
 * @param run Measure and verify one workload.
 */
export const runBenchmarkCases = async (cases, run) => {
	const failures = [];
	for(const workload of cases)
	{
		try
		{ await run(workload); }
		catch(error)
		{ failures.push(new Error(JSON.stringify(workload), { cause: error })); }
	}
	if(failures.length) throw new AggregateError(failures, "Failed benchmark configurations");
};

/**
 * Prewarm both operations, alternate measurement order, and check results outside timing.
 * Each sample uses the same adaptive batching as the browser benchmarks.
 *
 * @param left First synchronous operation.
 * @param right Second synchronous operation.
 * @param options Sample counts, result checker, and injectable measurement dependencies.
 * @param options.iterations Number of measured pairs.
 * @param options.warmupCount Number of excluded warmup pairs.
 * @param options.minimumMs Target elapsed time for each adaptive batch.
 * @param options.check Checks the last result from both batches outside timing.
 * @param options.sample Measures one operation; injectable for deterministic tests.
 * @param options.pause Yields between pairs; injectable for deterministic tests.
 */
export const measurePairedBenchmark = async (left, right, {
	iterations = 50, warmupCount = 5, minimumMs = 12, check = () => {}
	, sample = measureSyncBenchmark, pause = yieldToRuntime
} = {}) => {
	if(!Number.isSafeInteger(iterations) || iterations < 1)
		throw new RangeError("Benchmark iterations must be a positive safe integer");
	if(!Number.isSafeInteger(warmupCount) || warmupCount < 1)
		throw new RangeError("Benchmark warmupCount must be a positive safe integer");
	if(!Number.isFinite(minimumMs) || minimumMs <= 0)
		throw new RangeError("Benchmark minimumMs must be positive and finite");
	const leftSamples = [];
	const rightSamples = [];
	for(let index = 0; index < warmupCount + iterations; index += 1)
	{
		let leftSample;
		let rightSample;
		if(index % 2 === 0)
		{
			leftSample = sample(left, minimumMs);
			rightSample = sample(right, minimumMs);
		}
		else
		{
			rightSample = sample(right, minimumMs);
			leftSample = sample(left, minimumMs);
		}
		for(const measured of [leftSample, rightSample])
			if(!Number.isFinite(measured.milliseconds) || measured.milliseconds <= 0)
				throw new Error("Benchmark samples must be positive and finite");
		check(leftSample.result, rightSample.result);
		if(index >= warmupCount)
		{
			leftSamples.push(leftSample.milliseconds);
			rightSamples.push(rightSample.milliseconds);
		}
		// Let pending Wasm/JavaScript optimization finish between pairs, outside timing.
		await pause();
	}
	const summarize = samples => {
		samples.sort((a, b) => a - b);
		return {
			medianMs: samples[Math.floor(samples.length / 2)]
			, p95Ms: samples[Math.min(samples.length - 1, Math.ceil(samples.length * .95) - 1)]
		};
	};
	return { left: summarize(leftSamples), right: summarize(rightSamples) };
};

/**
 * Apply both budget limits to checked, prepared solver pairs.
 *
 * @param cases Inputs with maxMedianMs and maxRatio.
 * @param prepare Prepare a reusable benchmark outside the measured batches.
 * @param describe Label the measured input and its verified output.
 * @param warmupCount Excluded warmup pairs.
 */
export const runPairedBenchmarks = async (cases, prepare, describe, warmupCount = 5) => {
	const enforce = process.argv.includes("--assert") || process.argv.includes("--check");
	await runBenchmarkCases(cases, async configuration => {
		const benchmark = await prepare(configuration);
		try
		{
			let last;
			const { left, right } = await measurePairedBenchmark(benchmark.solve, benchmark.javascript, {
				warmupCount
				, check: (lean, js) => {
					benchmark.check(lean, js);
					last = lean;
				}
			});
			const ratio = left.medianMs / right.medianMs;
			const label = describe(benchmark, last);
			console.log(`${label}: Lean ${left.medianMs.toFixed(3)} ms, JS ${right.medianMs.toFixed(3)} ms, `
				+ `${ratio.toFixed(1)}x, Lean p95 ${left.p95Ms.toFixed(3)} ms`);
			if(enforce && (!Number.isFinite(ratio) || left.medianMs > configuration.maxMedianMs || ratio > configuration.maxRatio))
				throw new Error(`${label} exceeded ${configuration.maxMedianMs} ms / ${configuration.maxRatio}x budget`);
		}
		finally
		{ benchmark.dispose(); }
	});
};
