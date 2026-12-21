/**
 * Stateful JavaScript API for the compiled, proven Lean LRU cache.
 *
 * @file
 */

/** Load and initialize the generated package. */
import { packageLoader } from "../shared/package-loader.mjs";
const loadModule = packageLoader("./runtime/lean-lru-cache.mjs", import.meta.url);
import { pack, unpack, some, session } from "../shared/packed-words.mjs";

const MAX_CAPACITY = 65_536;
const MAX_OPERATIONS = 1_000_000;

const unsigned = (value, label, maximum = 0xffff_ffff) => {
	if(!Number.isInteger(value) || value < 0 || value > maximum)
		throw new RangeError(`${label} must be an integer from 0 through ${maximum}`);
	return value;
};

const operationsChecked = operations => {
	if(!(operations instanceof Uint32Array)) throw new TypeError("operations must be a Uint32Array");
	if(operations.length % 3 || operations.length / 3 > MAX_OPERATIONS)
		throw new RangeError("operations must contain at most 1,000,000 [kind, key, value] triples");
	for(let index = 0; index < operations.length; index += 3)
		if(operations[index] > 1) throw new RangeError("operation kind must be 0 (get) or 1 (put)");
	return operations;
};

/**
 * Create an independent cache with unsigned 32-bit keys and values.
 *
 * @param {number} capacity Maximum entries, including zero to disable storage.
 * @returns {Promise<object>} Synchronous get, put, entries, run, and dispose methods.
 */
export const createCache = async capacity => {
	unsigned(capacity, "capacity", MAX_CAPACITY);
	const api = await loadModule();
	const { live, advance, dispose } = session(api, api.create(capacity), "Cache");
	const get = key => {
		const [status, value] = advance(api.lookup(live(), unsigned(key, "key")), 4);
		return { hit: status === 1, value: status === 1 ? value : undefined };
	};
	const put = (key, value) => {
		const wire = advance(api.insert(live(), unsigned(key, "key"), unsigned(value, "value")), 4);
		return {
			replaced: wire[0] === 3
			, stored: wire[0] !== 5
			, evicted: wire[0] === 4 ? { key: wire[2], value: wire[3] } : null
		};
	};
	const entries = () => {
		const wire = unpack(api.snapshot(live()));
		if(wire.length > capacity * 2 || wire.length % 2) throw new Error("Invalid Lean snapshot");
		const result = [];
		for(let index = 0; index < wire.length; index += 2) result.push([wire[index], wire[index + 1]]);
		return result;
	};
	const run = operations => {
		const next = some(api.applyTrace(live(), pack(operationsChecked(operations))));
		return advance(next, operations.length / 3 * 4);
	};
	return { capacity, get, put, entries, run, dispose };
};

/**
 * Prepare an immutable operation trace for repeated independent runs from an empty cache.
 *
 * @param {number} capacity Maximum cache entries.
 * @param {Uint32Array} operations Input triples: 0/get or 1/put, key, value.
 * @returns {Promise<object>} A synchronous run returning outcome quads, plus dispose.
 */
export const prepareTrace = async (capacity, operations) => {
	unsigned(capacity, "capacity", MAX_CAPACITY);
	const bytes = pack(operationsChecked(operations));
	const words = bytes.length / 4 / 3 * 4;
	const api = await loadModule();
	const trace = some(api.prepare(capacity, bytes));
	const run = () => {
		if(trace.disposed) throw new Error("Trace has been disposed");
		const wire = unpack(api.replay(trace));
		if(wire.length !== words) throw new Error("Invalid Lean trace result");
		return wire;
	};
	return { run, dispose: () => trace.dispose() };
};

/** Resolve when the shared Lean runtime has initialized. */
export const ready = loadModule;
