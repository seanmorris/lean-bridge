/**
 * Bounded, independently owned calls into the compiled Lean certificate.
 *
 * @file
 */
import { packageLoader } from "../shared/package-loader.mjs";
const loadModule = packageLoader("./runtime/lean-tutte.mjs", import.meta.url);
import { pack, unpack, some } from "../shared/packed-words.mjs";

/** Load the installed package. */
export const initRuntime = () => loadModule();

/** Load the Lean runtime and return a synchronous exact certificate checker. */
export const createChecker = async () => {
	const api = await initRuntime();
	return ({ width, height, levels, squares }) => {
		if(![width, height].every(n => Number.isInteger(n) && n > 0 && n <= 256)) throw new RangeError("Dimensions must be integers from 1 to 256");
		if(!(levels instanceof Uint32Array) || !(squares instanceof Uint32Array)) throw new TypeError("Levels and squares must be Uint32Array values");
		if(levels.length < 2 || levels.length > 26 || !squares.length || squares.length % 5 || squares.length > 60) throw new RangeError("Expected 2–26 junctions and 1–12 square records");
		if([...levels, ...squares].some(word => word > 256)) throw new RangeError("Coordinates and indices must not exceed 256");
		const certificate = some(api.check(width, height, pack(levels), pack(squares)));
		let values;
		try
		{ values = unpack(api.flags(certificate)); }
		finally
		{ certificate.dispose(); }
		if(values.length !== 5 + 2 * levels.length) throw new Error("Invalid Lean certificate response");
		if(values.slice(0, 5).some(value => value > 1)) throw new Error("Invalid Lean certificate flags");
		return { tiling: values[0] === 1, electrical: values[1] === 1
			, simple: values[2] === 1, perfect: values[3] === 1
			, threeConnected: values[4] === 1
			, balances: Array.from({ length: levels.length }, (_, n) => ({ incoming: values[5 + n * 2], outgoing: values[6 + n * 2] })) };
	};
};
