/** @file Materialize the full DDA visitation order. */
import { paired } from "../shared/package-bench.mjs";
import { trace } from "./runtime.mjs";
import { ray } from "./reference.mjs";
/** Prepare equivalent timed inputs for both implementations. */
export function createBenchmark()
{
	const p = [0, 0, 0, 31, 26, 15];
	return paired(
		() => [...trace(...p)],
		() => ray(...p),
	);
}
