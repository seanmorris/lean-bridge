/** @file Independent augmenting DFS, one left endpoint at a time. */
/**
 * Construct an assignment and a tight cover without using the Lean solver.
 *
 * @param edges Compatibility pairs.
 */
export function propose(edges)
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
	const pairs = Array.from(owners, ([right, left]) => ({ left, right }));
	// From unmatched left endpoints, follow options and then matched edges back.
	// The unreached left endpoints plus reached right endpoints cover the graph.
	const matched = new Set(owners.values());
	const reached = new Set([...lists.keys()].filter(x => !matched.has(x)));
	const right = new Set();
	for(const x of reached)
		for(const y of lists.get(x))
		{
			right.add(y);
			if(owners.has(y)) reached.add(owners.get(y));
		}
	return {
		pairs
		, left: [...lists.keys()].filter(x => !reached.has(x))
		, right: [...right]
	};
}
