/**
 * Typed-array API for the compiled Lean topological-sort component.
 *
 * @file
 */

/** Load and initialize the generated package. */
import { packageLoader } from "../shared/package-loader.mjs";
const loadModule = packageLoader("./runtime/lean-topological-sort.mjs", import.meta.url);
import { pack, unpack, some } from "../shared/packed-words.mjs";

const validate = ({ vertexCount, edges }) => {
	if(!Number.isSafeInteger(vertexCount) || vertexCount < 0 || vertexCount > 0x7fff_ffff)
		throw new RangeError("vertexCount must be a nonnegative 31-bit integer");
	if(!(edges instanceof Uint32Array) || edges.length % 2 !== 0)
		throw new TypeError("edges must be a Uint32Array of endpoint pairs");
	if(edges.length + vertexCount + 1 > 0x3fff_ffff)
		throw new RangeError("Graph storage exceeds the Wasm32 allocation limit");
	for(const endpoint of edges) if(endpoint >= vertexCount) throw new RangeError("edges contains an out-of-range endpoint");
};

const parse = output => {
	if(output.length < 1) throw new Error("Lean returned an empty topological result");
	const tag = output[0];
	if(tag === 2) throw new Error("Lean could not certify the graph result");
	if(tag > 1) throw new Error("Lean returned an unknown topological result tag");
	return { kind: tag === 0 ? "order" : "cycle", vertices: Uint32Array.from(output.subarray(1)) };
};

/**
 * Sort a finite directed graph or return one directed cycle.
 *
 * @param request Vertex count and flat directed endpoint pairs.
 * @param entrypoint Exported Wasm function that handles this request.
 */
const runGraph = async (request, entrypoint) => {
	const { api, graph } = await prepare(request);
	try
	{ return parse(unpack(api[entrypoint](graph))); }
	finally
	{ graph.dispose(); }
};

const prepare = async request => {
	validate(request);
	const { vertexCount } = request;
	const bytes = pack(request.edges);
	const api = await loadModule();
	return { api, graph: some(api.prepare(vertexCount, bytes)) };
};

/**
 * Sort a finite directed graph or return one directed cycle.
 *
 * @param request Vertex count and flat directed endpoint pairs.
 */
export const sortGraph = request => runGraph(request, "solve");

/**
 * Run the constructive total solver directly, for independent fallback verification.
 *
 * @param request Vertex count and flat directed endpoint pairs.
 */
export const sortGraphTotal = request => runGraph(request, "solveTotal");

/**
 * Prepare an immutable graph and return a synchronous checked solver.
 * Each solver owns its graph and output allocation. Call solver.dispose() when done.
 *
 * @param request Immutable vertex count and directed endpoint pairs.
 */
export const prepareSort = async request => {
	const { api, graph } = await prepare(request);
	const solve = () => {
		if(graph.disposed) throw new Error("Prepared topological-sort solver has been disposed");
		return parse(unpack(api.solve(graph)));
	};
	solve.dispose = () => graph.dispose();
	return solve;
};

/** Resolve after the compiled Lean runtime is initialized. */
export const ready = loadModule;
