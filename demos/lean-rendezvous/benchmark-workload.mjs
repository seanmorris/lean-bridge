/** @file Measure five-drive assignment with the resident library. */
import { paired } from "../shared/package-bench.mjs";
import { library, place } from "./runtime.mjs";
import { winners } from "./reference.mjs";
/** Prepare equivalent timed inputs for both implementations. */
export function createBenchmark()
{
	const keys = Array.from({ length: 1024 }, (_, i) => i)
		,lib = library(keys);
	return paired(
		() => place({ library: lib, first: 0, others: [1, 2, 3, 4] }).map((x) => x.owner),
		() => winners(keys, [0, 1, 2, 3, 4]),
		() => lib.dispose(),
	);
}
