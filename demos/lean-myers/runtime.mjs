/**
 * Owned generic token-sequence handles for the compiled Lean shortest-edit solver.
 *
 * @file
 */

import { packageLoader } from "../shared/package-loader.mjs";
const loadModule = packageLoader("./runtime/lean-myers.mjs", import.meta.url);
import { pack, unpack, some } from "../shared/packed-words.mjs";

export const MAX_TOTAL_TOKENS = 4096;
const HEADER_WORDS = 6;

/** Initialize the shared Lean package once. */
export const initRuntime = () => loadModule();

/**
 * Snapshot generic uint32 token sequences and prepare an independently owned solver.
 *
 * @param {object} request Before and after Uint32Array token sequences.
 * @returns {Promise<((diagnostic?: boolean) => object) & {dispose: () => void}>} Synchronous solver with disposal.
 */
export const prepareDiff = async request => {
	if(!request || !(request.before instanceof Uint32Array) || !(request.after instanceof Uint32Array))
		throw new TypeError("before and after must be Uint32Array token sequences");
	if(request.before.length + request.after.length > MAX_TOTAL_TOKENS)
		throw new RangeError(`At most ${MAX_TOTAL_TOKENS.toLocaleString("en-US")} combined tokens are supported`);
	const before = request.before.slice();
	const after = request.after.slice();
	const total = before.length + after.length;
	if(total > MAX_TOTAL_TOKENS)
		throw new RangeError(`At most ${MAX_TOTAL_TOKENS.toLocaleString("en-US")} combined tokens are supported`);
	const api = await initRuntime();
	const problem = some(api.prepare(pack(before), pack(after)));
	const capacity = HEADER_WORDS + total;
	const solve = (diagnostic = false) => {
		if(problem.disposed) throw new Error("Prepared edit sequences have been disposed");
		if(typeof diagnostic !== "boolean") throw new TypeError("diagnostic must be a boolean");
		if(diagnostic && total > 12)
			throw new RangeError("Exhaustive diagnostics require at most 12 combined tokens");
		const wire = unpack(diagnostic ? api.solveTotal(problem) : api.solve(problem));
		const length = wire.length;
		if(length < HEADER_WORDS || length > capacity) throw new Error("Invalid Lean edit-script result length");
		if(wire[0] !== 0 || wire[1] > total || wire[2] !== before.length || wire[3] !== after.length
			|| wire[4] !== length - HEADER_WORDS || wire[5] > 1)
			throw new Error("Invalid Lean edit-script result header");
		return { distance: wire[1], operations: wire.slice(HEADER_WORDS), usedFallback: wire[5] === 1 };
	};
	solve.dispose = () => problem.dispose();
	return solve;
};

/**
 * Compute a shortest edit script and release temporary prepared storage.
 *
 * @param {Uint32Array} before Original sequence.
 * @param {Uint32Array} after Target sequence.
 */
export const diffTokens = async (before, after) => {
	const solve = await prepareDiff({ before, after });
	try
	{ return solve(); }
	finally
	{ solve.dispose(); }
};

/**
 * Exercise the proved reference on tiny token sequences.
 *
 * @param {Uint32Array} before Original sequence.
 * @param {Uint32Array} after Target sequence.
 */
export const diffTokensTotal = async (before, after) => {
	const solve = await prepareDiff({ before, after });
	try
	{ return solve(true); }
	finally
	{ solve.dispose(); }
};
