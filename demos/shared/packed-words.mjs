/** @file Portable copies between typed demo inputs and the packages' little-endian byte vectors. */
const littleEndian = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;

/**
 * Snapshot packed words before asynchronous initialization.
 *
 * @param values A signed or unsigned 32-bit typed array.
 */
export const pack = values => {
	if(littleEndian) return new Uint8Array(values.buffer, values.byteOffset, values.byteLength).slice();
	const bytes = new Uint8Array(values.byteLength);
	const view = new DataView(bytes.buffer);
	for(let i = 0; i < values.length; i++) view.setUint32(i * 4, values[i], true);
	return bytes;
};

/**
 * Interpret an independently owned package result as little-endian words.
 *
 * @param bytes Generated Uint8Array result.
 */
export const unpack = bytes => {
	if(bytes.length % 4) throw new Error("Truncated package result");
	if(littleEndian && bytes.byteOffset % 4 === 0)
		return new Uint32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4);
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
	return Uint32Array.from({ length: bytes.length / 4 }, (_, i) => view.getUint32(i * 4, true));
};

/**
 * Reject invalid requests at the package boundary.
 *
 * @param result A tagged Lean option.
 */
export const some = result => {
	if(result.tag !== "some") throw new RangeError("Lean rejected the input");
	return result.value;
};

/**
 * Commit the next immutable state only after its result has been copied.
 *
 * @param api Generated package.
 * @param initial First owned lease.
 * @param label Name for diagnostics.
 */
export const session = (api, initial, label) => {
	let current = initial;
	const live = () => {
		if(current.disposed) throw new Error(label + " has been disposed");
		return current;
	};
	const advance = (next, length, read = state => api.outcome(state)) => {
		try
		{
			const wire = unpack(read(next, length));
			if(wire.length !== length) throw new Error("Invalid " + label + " result length");
			current.dispose();
			current = next;
			return wire;
		}
		catch(error)
		{
			next.dispose();
			throw error;
		}
	};
	return { live, advance, dispose: () => current.dispose() };
};
