/** @file Keep bounded scalar copies private to one immutable YAML View. */

/**
 * Save only small scalar snapshots. The caller owns the original, including
 * any nested float tag, and must be free to mutate it immediately.
 *
 * @param cache - Per-View storage cleared on owner retirement.
 * @param value - Fresh typed snapshot.
 */
export function rememberScalar(cache, value)
{
	switch(value.kind)
	{
		case "null": case "bool": case "float": break;
		case "str":
			if(value.s.length > 128) return;
			break;
		case "int":
			if(value.n < -(1n << 63n) || value.n >= (1n << 63n)) return;
			break;
		default: return;
	}
	cache.snapshot = structuredClone(value);
}
