/**
 * Owned prepared graph handles for the compiled Lean SCC solver.
 *
 * @file
 */

import { packageLoader } from "../shared/package-loader.mjs";
const loadModule = packageLoader("./runtime/lean-tarjan.mjs", import.meta.url);
import { pack, unpack, some } from "../shared/packed-words.mjs";

const MAX_NAT = 0x7fff_ffff;
const MAX_ALLOCATION_WORDS = 0x3fff_ffff;

/** Initialize the shared Lean package once. */
export const initRuntime = () => loadModule();

const validate = ({ vertexCount, offsets, targets }) => {
	if(!Number.isSafeInteger(vertexCount) || vertexCount < 0 || vertexCount > MAX_NAT)
		throw new RangeError("vertexCount must be a nonnegative 31-bit integer");
	if(vertexCount + 1 > MAX_ALLOCATION_WORDS)
		throw new RangeError("Graph output exceeds the Wasm32 allocation limit");
	for(const [name, values] of Object.entries({ offsets, targets }))
		if(!(values instanceof Uint32Array)) throw new TypeError(`${name} must be a Uint32Array`);
	if(offsets.length !== vertexCount + 1)
		throw new RangeError("CSR offsets must contain vertexCount + 1 entries");
	if(offsets.length + targets.length > MAX_ALLOCATION_WORDS)
		throw new RangeError("Graph input exceeds the Wasm32 allocation limit");
	if(offsets[0] !== 0 || offsets[vertexCount] !== targets.length)
		throw new RangeError("CSR offsets must start at zero and end at the edge count");
	for(let vertex = 0; vertex < vertexCount; vertex += 1)
		if(offsets[vertex] > offsets[vertex + 1] || offsets[vertex + 1] > targets.length)
			throw new RangeError("CSR offsets must be monotone and in bounds");
	for(const target of targets)
		if(target >= vertexCount) throw new RangeError("CSR contains an out-of-range target");
};

// The browser groups and draws these proved labels; it does not compute SCCs.
const describe = (labels, offsets, targets, usedFallback) => {
	const members = new Map();
	for(let vertex = 0; vertex < labels.length; vertex += 1)
	{
		const root = labels[vertex];
		if(root >= labels.length || labels[root] !== root) throw new Error("Invalid Lean component label");
		if(!members.has(root)) members.set(root, []);
		members.get(root).push(vertex);
	}
	const roots = [...members.keys()].sort((left, right) => left - right);
	const links = new Map(roots.map(root => [root, new Set()]));
	for(let vertex = 0; vertex < labels.length; vertex += 1)
		for(let index = offsets[vertex]; index < offsets[vertex + 1]; index += 1)
			if(labels[vertex] !== labels[targets[index]]) links.get(labels[vertex]).add(labels[targets[index]]);
	const pairs = [];
	for(const root of roots)
		for(const target of [...links.get(root)].sort((left, right) => left - right)) pairs.push(root, target);
	return { labels, componentCount: roots.length
		, components: roots.map(root => Uint32Array.from(members.get(root)))
		, condensation: Uint32Array.from(pairs), usedFallback };
};

/**
 * Copy and prepare a generic CSR graph. The synchronous solver owns its graph
 * until dispose() is called; independent handles may safely be interleaved.
 *
 * @param request Directed CSR graph, including empty graphs and duplicate edges.
 */
export const prepareGraph = async request => {
	validate(request);
	// Snapshot before awaiting initialization so caller mutation cannot change the request.
	const { vertexCount } = request;
	const offsets = request.offsets.slice();
	const targets = request.targets.slice();
	const api = await initRuntime();
	const problem = some(api.prepare(vertexCount, pack(offsets), pack(targets)));
	const capacity = vertexCount + 1;
	const solve = (diagnostic = false) => {
		if(problem.disposed) throw new Error("Prepared SCC graph has been disposed");
		if(typeof diagnostic !== "boolean") throw new TypeError("diagnostic must be a boolean");
		const wire = unpack(diagnostic ? api.solveTotal(problem) : api.solve(problem));
		const length = wire.length;
		if(length !== capacity) throw new Error("Invalid Lean SCC result length");
		if(wire[vertexCount] > 1) throw new Error("Invalid Lean SCC fallback flag");
		return describe(wire.slice(0, vertexCount), offsets, targets, wire[vertexCount] === 1);
	};
	solve.dispose = () => problem.dispose();
	return solve;
};

/**
 * Solve one directed graph and release its prepared handle.
 *
 * @param request Generic directed CSR graph.
 */
export const solveGraph = async request => {
	const solve = await prepareGraph(request);
	try
	{ return solve(); } finally
	{ solve.dispose(); }
};

/**
 * Exercise the proved cubic reference directly on small diagnostic graphs.
 *
 * @param request Generic directed CSR graph.
 */
export const solveGraphTotal = async request => {
	const solve = await prepareGraph(request);
	try
	{ return solve(true); } finally
	{ solve.dispose(); }
};
