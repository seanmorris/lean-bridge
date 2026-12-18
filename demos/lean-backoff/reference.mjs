/** @file Independent integer jitter for a bounded retry ceiling. */
/**
 * Compute an independently seeded delay.
 *
 * @param base Initial delay.
 * @param cap Maximum delay.
 * @param i Index.
 * @param seed Random stream input.
 */
export function delay(base, cap, i, seed)
{
	let x = seed;
	x ^= x << 13;
	x ^= x >>> 17;
	x ^= x << 5;
	return 1 + ((x >>> 0) % Math.min(cap, base * 2 ** i));
}
