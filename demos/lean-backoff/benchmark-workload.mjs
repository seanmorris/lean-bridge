/** @file Compare seeded jitter across 128 separate calls. */
import { paired } from "../shared/package-bench.mjs";
import { delay } from "./runtime.mjs";
import { delay as js } from "./reference.mjs";
/** Prepare equivalent timed inputs for both implementations. */
export function createBenchmark()
{
	const run = (f) => Array.from({ length: 128 }, (_, i) => f(2, 32, i % 12, i * 78643));
	return paired(
		() => run(delay),
		() => run(js),
	);
}
