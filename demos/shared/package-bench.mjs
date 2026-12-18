/** @file Alternate timed calls; check outcomes outside both clocks. */
import { measureSyncBenchmark } from "./browser-benchmark.mjs";
/**
 * Time two equivalent workloads in alternating order.
 *
 * @param lean Generated package operation.
 * @param js Independent reference operation.
 * @param dispose Resource cleanup.
 */
export function paired(lean, js, dispose = () => {})
{
	return {
		dispose
		, /**
		 * Compare outputs outside the measurement interval.
		 *
		 * @param i Index.
		 */
		sample(i) {
			let l, j;
			if(i % 2)
			{
				j = measureSyncBenchmark(js, 4);
				l = measureSyncBenchmark(lean, 4);
			} else
			{
				l = measureSyncBenchmark(lean, 4);
				j = measureSyncBenchmark(js, 4);
			}
			if(JSON.stringify(l.result) !== JSON.stringify(j.result))
				throw Error("Differential benchmark mismatch");
			return { leanMs: l.milliseconds, javascriptMs: j.milliseconds };
		}
	};
}
