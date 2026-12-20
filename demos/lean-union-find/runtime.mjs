/**
 * Typed-array API for the compiled Lean union-find component.
 *
 * @file
 */

/** Load and initialize the generated package. */
import { packageLoader } from "../shared/package-loader.mjs";
const loadModule = packageLoader("./runtime/lean-union-find.mjs", import.meta.url);
import { pack, unpack, some } from "../shared/packed-words.mjs";

export const UNION = 0;
export const CONNECTED = 1;

const requireCount = count => {
	if(!Number.isSafeInteger(count) || count < 0 || count > 0x7fff_ffff)
	{
		throw new RangeError("elementCount must be a nonnegative 31-bit integer");
	}
};

const requireArray = (values, name, multiple) => {
	if(!(values instanceof Uint32Array)) throw new TypeError(`${name} must be a Uint32Array`);
	if(values.length % multiple !== 0) throw new RangeError(`${name} length must be divisible by ${multiple}`);
};

const parsePartition = (words, count) => {
	if(words.length !== count * 3) throw new Error("Invalid partition");
	return {
		representatives: words.slice(0, count)
		, parents: words.slice(count, count * 2)
		, sizes: words.slice(count * 2)
	};
};

/**
 * Build the exact partition induced by a flat array of undirected endpoint pairs.
 *
 * @param root0 Partition request.
 * @param root0.elementCount Number of finite elements to partition.
 * @param root0.links Flat undirected endpoint pairs.
 */
export const partition = async ({ elementCount, links }) => {
	const solve = await preparePartition({ elementCount, links });
	try
	{ return solve(); }
	finally
	{ solve.dispose(); }
};

/**
 * Prepare one fixed graph and return a synchronous partition operation for benchmarking.
 * Input conversion happens once; each call runs the checked Lean implementation and copies
 * its representatives out of Wasm memory.
 *
 * @param root0 Partition request.
 * @param root0.elementCount Number of finite elements to partition.
 * @param root0.links Flat undirected endpoint pairs.
 * @returns {Promise<() => {representatives: Uint32Array}>} Prepared operation.
 */
export const preparePartition = async ({ elementCount, links }) => {
	requireCount(elementCount);
	requireArray(links, "links", 2);
	for(const endpoint of links)
	{
		if(endpoint >= elementCount) throw new RangeError("links contains an out-of-range endpoint");
	}
	if(elementCount > 0x3fff_ffff) throw new RangeError("Partition output exceeds the Wasm32 allocation limit");
	const bytes = pack(links);
	const api = await loadModule();
	const graph = some(api.prepare(elementCount, bytes));
	const solve = () => {
		if(graph.disposed) throw new Error("Prepared partition has been disposed");
		const representatives = unpack(api.solve(graph));
		if(representatives.length !== elementCount) throw new Error("Invalid partition");
		return { representatives };
	};
	solve.dispose = () => graph.dispose();
	return solve;
};

/**
 * Build a diagnostic partition that also exposes the internal parent and size arrays.
 *
 * @param root0 Partition request.
 * @param root0.elementCount Number of finite elements to partition.
 * @param root0.links Flat undirected endpoint pairs.
 */
export const partitionDebug = async ({ elementCount, links }) => {
	requireCount(elementCount);
	requireArray(links, "links", 2);
	for(const endpoint of links)
	{
		if(endpoint >= elementCount) throw new RangeError("links contains an out-of-range endpoint");
	}
	const bytes = pack(links);
	const api = await loadModule();
	const graph = some(api.prepare(elementCount, bytes));
	try
	{ return parsePartition(unpack(api.inspectGraph(graph)), elementCount); }
	finally
	{ graph.dispose(); }
};

/**
 * Execute UNION and CONNECTED triples in order and return the query results.
 *
 * @param root0 Operation-stream request.
 * @param root0.elementCount Number of finite elements in the forest.
 * @param root0.operations Flat opcode and endpoint triples.
 */
export const runOperations = async ({ elementCount, operations }) => {
	requireCount(elementCount);
	requireArray(operations, "operations", 3);
	let queryCount = 0;
	for(let index = 0; index < operations.length; index += 3)
	{
		const opcode = operations[index];
		if(opcode !== UNION && opcode !== CONNECTED) throw new RangeError("operations contains an unknown opcode");
		if(operations[index + 1] >= elementCount || operations[index + 2] >= elementCount)
		{
			throw new RangeError("operations contains an out-of-range endpoint");
		}
		if(opcode === CONNECTED) queryCount += 1;
	}
	const bytes = pack(operations);
	const api = await loadModule();
	const words = unpack(some(api.run(elementCount, bytes)));
	if(words[0] !== queryCount) throw new Error("Lean union-find returned a malformed query count");
	return {
		queries: words.slice(1, 1 + queryCount)
		, ...parsePartition(words.subarray(1 + queryCount), elementCount)
	};
};

/** Loads and initializes the compiled Lean module. */
export const ready = loadModule;
