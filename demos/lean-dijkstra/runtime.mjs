/**
 * Typed CSR convenience API over the generated Lean Bridge package.
 *
 * @file
 */
import { packageLoader } from "../shared/package-loader.mjs";
const loadModule = packageLoader("./runtime/lean-dijkstra.mjs", import.meta.url);
const littleEndian = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;

// Keep the caller's snapshot across the asynchronous module load.
const snapshotWords = values => {
	if(littleEndian) return new Uint8Array(values.buffer, values.byteOffset, values.byteLength).slice();
	const bytes = new Uint8Array(values.byteLength);
	const view = new DataView(bytes.buffer);
	for(let i = 0; i < values.length; i++) view.setUint32(i * 4, values[i], true);
	return bytes;
};

const validateGraph = ({ vertexCount, offsets, targets, weights }) => {
	if(!Number.isSafeInteger(vertexCount) || vertexCount < 1 || vertexCount > 0x7fff_ffff)
		throw new RangeError("vertexCount must be a positive 31-bit integer");
	if(!(offsets instanceof Uint32Array) || offsets.length !== vertexCount + 1)
		throw new TypeError("offsets must be a vertexCount + 1 Uint32Array");
	if(!(targets instanceof Uint32Array) || !(weights instanceof Uint32Array) || targets.length !== weights.length)
		throw new TypeError("targets and weights must be equal-length Uint32Arrays");
	if(offsets[0] !== 0 || offsets[vertexCount] !== targets.length)
		throw new RangeError("CSR offsets must start at zero and end at the edge count");
	const seen = new Uint32Array(vertexCount);
	for(let vertex = 0; vertex < vertexCount; vertex++)
	{
		if(offsets[vertex] > offsets[vertex + 1] || offsets[vertex + 1] > targets.length)
			throw new RangeError("CSR offsets must be monotone and in bounds");
		for(let edge = offsets[vertex]; edge < offsets[vertex + 1]; edge++)
		{
			const endpoint = targets[edge];
			if(endpoint >= vertexCount) throw new RangeError("CSR contains an out-of-range target");
			if(seen[endpoint] === vertex + 1)
				throw new RangeError("Duplicate targets in a CSR row are not supported");
			seen[endpoint] = vertex + 1;
		}
	}
};

const validateEndpoints = (vertexCount, start, target) => {
	if(!Number.isInteger(start) || !Number.isInteger(target)
		|| start < 0 || start >= vertexCount || target < 0 || target >= vertexCount)
		throw new RangeError("Dijkstra endpoints must be in-range integer vertices");
};

/**
 * Run the generic weighted-graph solver compiled from `DijkstraCore.lean`.
 *
 * @param root0 - Generic weighted graph request.
 * @param root0.vertexCount - Number of vertices represented by the matrix.
 * @param root0.offsets - CSR row offsets with `vertexCount + 1` entries.
 * @param root0.targets - CSR edge targets.
 * @param root0.weights - Non-negative edge weights parallel to `targets`.
 * @param root0.start - Source vertex.
 * @param root0.target - Target vertex.
 * @returns {Promise<number[]>} The certified shortest path, including both endpoints, or an empty array.
 */
export const shortestPath = async ({ vertexCount, offsets, targets, weights, start, target }) => {
	validateEndpoints(vertexCount, start, target);
	const solve = await prepareShortestPath({ vertexCount, offsets, targets, weights });
	try
	{ return solve(start, target); }
	finally
	{ solve.dispose(); }
};

/**
 * Prepare an immutable weighted graph once for repeated certified queries.
 *
 * @param root0 - Generic weighted graph without query endpoints.
 * @param root0.vertexCount - Number of vertices represented by the graph.
 * @param root0.offsets - CSR row offsets with `vertexCount + 1` entries.
 * @param root0.targets - CSR edge targets.
 * @param root0.weights - Non-negative edge weights parallel to `targets`.
 * @returns {Promise<(start: number, target: number) => number[]>} Prepared solver.
 */
export const prepareShortestPath = async ({ vertexCount, offsets, targets, weights }) => {
	validateGraph({ vertexCount, offsets, targets, weights });
	const input = [offsets, targets, weights].map(snapshotWords);
	const api = await loadModule();
	const result = api.prepareBytes(...input);
	if(result.tag !== "some") throw new RangeError("Invalid CSR graph");
	const graph = result.value;
	const solve = (start, target) => {
		if(graph.disposed) throw new Error("Prepared Dijkstra graph has been disposed");
		validateEndpoints(vertexCount, start, target);
		return Array.from(api.query(graph, start, target));
	};
	solve.dispose = () => graph.dispose();
	return solve;
};

/** Resolve after the compiled Lean runtime is ready. */
export const ready = loadModule;
