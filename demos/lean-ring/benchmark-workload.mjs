/** @file Compare bounded writes, including handle disposal. */
import { paired } from "../shared/package-bench.mjs";
import { create, push, read } from "./runtime.mjs";
/** Prepare equivalent timed inputs for both implementations. */
export function createBenchmark()
{
	const frames = Array.from({ length: 64 }, (_, i) => "frame " + i);
	return paired(
		() => {
			let b = create(24);
			for(const x of frames)
{
				const next = push(b.state, x);
				b.state.dispose();
				b = next;
}
			try
{
				return read(b.state, 23).value;
} finally
{
				b.state.dispose();
}
		},
		() => {
			const slots = Array(24);
			let h = 0;
			for(const x of frames)
{
				slots[h] = x;
				h = (h + 1) % 24;
}
			return slots[h];
		},
	);
}
