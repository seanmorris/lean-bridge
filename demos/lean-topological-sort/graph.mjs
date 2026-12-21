/** @file Analyze prerequisite edges with the two generated Lean graph packages. */
import { sortGraph } from "./runtime.mjs";
import { solveGraph } from "../lean-tarjan/runtime.mjs";

/**
 * Return one install order or one cycle, plus the complete SCC partition.
 * Snapshot all user data before either runtime starts loading.
 *
 * @param graph Unique node IDs and [prerequisite, dependent] pairs.
 * @param graph.nodes Nonempty strings or nonnegative safe integers.
 * @param graph.edges Pairs of IDs from the node list.
 */
export async function analyzeDependencies({ nodes, edges })
{
	if(!Array.isArray(nodes) || !Array.isArray(edges)) throw new TypeError("Expected nodes and edges arrays");
	const ids = Array.from(nodes);
	const index = new Map();
	const vertexCount = ids.length;
	if(vertexCount + 1 > 0x3fff_ffff) throw new RangeError("Too many nodes for Wasm32");
	for(const [i, id] of ids.entries())
	{
		if(!(typeof id === "string" && id.length) && !(Number.isSafeInteger(id) && id >= 0))
			throw new TypeError(`Invalid node ID at nodes[${i}]`);
		if(index.has(id)) throw new RangeError(`Duplicate node ID at nodes[${i}]`);
		index.set(id, i);
	}
	const adjacent = ids.map(() => new Set());
	let count = 0;
	for(const [i, pair] of edges.entries())
	{
		if(!Array.isArray(pair) || pair.length !== 2) throw new TypeError(`Expected a pair at edges[${i}]`);
		const from = index.get(pair[0]);
		const to = index.get(pair[1]);
		if(from === undefined || to === undefined) throw new RangeError(`Unknown endpoint at edges[${i}]`);
		if(adjacent[from].has(to)) continue;
		adjacent[from].add(to);
		count++;
	}
	if(vertexCount + 1 + 2 * count > 0x3fff_ffff) throw new RangeError("Too many edges for Wasm32");

	// Emit both wire formats from the same traversal, including empty rows.
	const pairs = new Uint32Array(2 * count);
	const offsets = new Uint32Array(vertexCount + 1);
	const targets = new Uint32Array(count);
	let cursor = 0;
	for(const [from, row] of adjacent.entries())
	{
		for(const to of row)
		{
			pairs[2 * cursor] = from;
			pairs[2 * cursor + 1] = to;
			targets[cursor++] = to;
		}
		offsets[from + 1] = cursor;
	}
	const [result, partition] = await Promise.all([
		sortGraph({ vertexCount, edges: pairs })
		, solveGraph({ vertexCount, offsets, targets })
	]);
	const byId = vertex => ids[vertex];
	const components = partition.components.map(group => Array.from(group, byId));
	const cyclicComponents = components.filter(group => {
		const first = index.get(group[0]);
		return group.length > 1 || adjacent[first].has(first);
	});
	return { kind: result.kind, vertices: Array.from(result.vertices, byId), components, cyclicComponents };
}
