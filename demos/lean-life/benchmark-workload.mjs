/** @file Measure a full generation on the same fixed board. */
import { paired } from "../shared/package-bench.mjs";
import { step } from "./runtime.mjs";
import { reference } from "./reference.mjs";
import { width, height } from "./scenario.mjs";

/** Precompute a deterministic mix of live and dead cells. */
export function createBenchmark()
{
	let state = 321;
	const cells = Uint8Array.from({ length: width * height }, () => {
		state = (Math.imul(1664525, state) + 1013904223) >>> 0;
		return Number(state < 0x40000000);
	});
	return paired(() => step(width, height, cells), () => reference(width, height, cells));
}
