/** @file Independent augmenting DFS, one left endpoint at a time. */
/**
 * Count independent pairs using augmenting paths.
 *
 * @param edges Compatibility pairs.
 */
export function maximum(edges)
{
	const lists = new Map()
		,owners = new Map();
	for(const { left, right } of edges)
	{
		if(!lists.has(left)) lists.set(left, []);
		lists.get(left).push(right);
	}
	/**
	 * Search for an available endpoint along an alternating path.
	 *
	 * @param x Input value.
	 * @param seen Visited right vertices.
	 */
	function assign(x, seen)
	{
		for(const y of lists.get(x))
		{
			if(seen.has(y)) continue;
			seen.add(y);
			if(!owners.has(y) || assign(owners.get(y), seen))
			{
				owners.set(y, x);
				return true;
			}
		}
		return false;
	}
	for(const x of lists.keys()) assign(x, new Set());
	return owners.size;
}
