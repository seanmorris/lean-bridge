/**
 * Owned signed-integer AABB snapshots for compiled Lean sweep and prune.
 *
 * @file
 */

import { packageLoader } from "../shared/package-loader.mjs";
const loadModule = packageLoader("./runtime/lean-sweep-and-prune.mjs", import.meta.url);
import { pack, unpack, some } from "../shared/packed-words.mjs";

export const MAX_BOXES = 1024;
const HEADER_WORDS = 6;

/** Initialize the shared Lean package once. */
export const initRuntime = () => loadModule();

/**
 * Snapshot boxes before awaiting; each call sorts and sweeps the complete snapshot.
 *
 * @param {object} request Packed Int32Array boxes, dimensions (2 or 3), and optional axis.
 * @returns {Promise<(() => object) & {dispose: () => void}>} Owned reusable solver.
 */
export const prepareSweep = async request => {
	if(!request || !(request.boxes instanceof Int32Array))
		throw new TypeError("boxes must be an Int32Array of lower coordinates followed by upper coordinates");
	const { dimensions, axis = 0 } = request;
	if(dimensions !== 2 && dimensions !== 3) throw new RangeError("dimensions must be 2 or 3");
	if(!Number.isInteger(axis) || axis < 0 || axis >= dimensions)
		throw new RangeError("axis must name one of the box dimensions");
	const stride = dimensions * 2;
	if(request.boxes.length % stride) throw new RangeError("Each box must contain one lower and upper coordinate per axis");
	if(request.boxes.length / stride > MAX_BOXES) throw new RangeError(`At most ${MAX_BOXES} boxes are supported`);
	const boxes = request.boxes.slice();
	const count = boxes.length / stride;
	if(!Number.isInteger(count) || count > MAX_BOXES) throw new RangeError("Invalid box snapshot length");
	for(let index = 0; index < boxes.length; index += stride)
		for(let dimension = 0; dimension < dimensions; dimension++)
			if(boxes[index + dimension] > boxes[index + dimensions + dimension])
				throw new RangeError(`Box ${index / stride} has a lower coordinate above its upper coordinate`);
	const api = await initRuntime();
	const problem = some(api.prepare(dimensions, axis, pack(boxes)));
	const maximumPairs = count * (count - 1) / 2;
	const capacity = HEADER_WORDS + 4 * maximumPairs;
	const solve = () => {
		if(problem.disposed) throw new Error("Prepared boxes have been disposed");
		const wire = unpack(api.solve(problem));
		const length = wire.length;
		if(length < HEADER_WORDS || length > capacity) throw new Error("Invalid Lean pair output length");
		if(wire[0] !== 0 || wire[1] !== count || wire[2] !== dimensions || wire[3] !== axis
			|| wire[4] > maximumPairs || wire[5] > wire[4] || length !== HEADER_WORDS + 2 * (wire[4] + wire[5]))
			throw new Error("Invalid Lean pair output header");
		const split = HEADER_WORDS + 2 * wire[4];
		return { candidates: wire.slice(HEADER_WORDS, split), overlaps: wire.slice(split) };
	};
	solve.dispose = () => problem.dispose();
	return solve;
};

/**
 * Find all projection candidates and exact box overlaps, releasing prepared storage.
 *
 * @param {object} request Packed Int32Array boxes, dimensions, and optional axis.
 */
export const findOverlaps = async request => {
	const solve = await prepareSweep(request);
	try
	{ return solve(); }
	finally
	{ solve.dispose(); }
};
