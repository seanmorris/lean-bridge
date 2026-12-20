/**
 * Typed-array API for the compiled Lean Aho–Corasick component.
 *
 * @file
 */

/** Load and initialize the generated package. */
import { packageLoader } from "../shared/package-loader.mjs";
const loadModule = packageLoader("./runtime/lean-aho-corasick.mjs", import.meta.url);
import { pack, unpack, some } from "../shared/packed-words.mjs";

const encoder = new TextEncoder();

const normalizeBytes = (value, label) => {
	if(value instanceof Uint8Array) return value;
	if(typeof value === "string") return encoder.encode(value);
	throw new TypeError(`${label} must be a string or Uint8Array`);
};

const encodePatterns = patterns => {
	if(!Array.isArray(patterns) || patterns.length === 0) throw new TypeError("patterns must be a nonempty array");
	const encoded = patterns.map((pattern, index) => {
		const bytes = normalizeBytes(pattern, `patterns[${index}]`);
		if(bytes.length === 0) throw new RangeError("empty patterns are not supported");
		return bytes.slice();
	});
	const offsets = new Uint32Array(encoded.length + 1);
	let length = 0;
	for(let index = 0; index < encoded.length; index += 1)
	{
		length += encoded[index].length;
		if(length > 0xffff_ffff) throw new RangeError("Pattern storage exceeds the Wasm32 allocation limit");
		offsets[index + 1] = length;
	}
	const tokens = new Uint8Array(length);
	let cursor = 0;
	for(const pattern of encoded)
	{ tokens.set(pattern, cursor); cursor += pattern.length; }
	return { encoded, offsets, tokens };
};

/**
 * Compile patterns once and return synchronous batch and streaming scanners.
 *
 * @param {Array<string | Uint8Array>} patterns Exact nonempty patterns to compile.
 * @returns {Promise<object>} Prepared synchronous scanners and a disposal hook.
 */
export const prepareMatcher = async patterns => {
	const { encoded, offsets, tokens } = encodePatterns(patterns);
	const api = await loadModule();
	const machine = some(api.prepare(pack(offsets), tokens));
	const scanBytes = value => {
		if(machine.disposed) throw new Error("Matcher has been disposed");
		const bytes = normalizeBytes(value, "input");
		if(bytes.length * (1 + encoded.length * 12) + 4 > 0xffff_ffff)
			throw new RangeError("Scan exceeds the Wasm32 allocation limit");
		const matches = unpack(api.scan(machine, bytes));
		if(matches.length % 3 !== 0) throw new Error("Lean returned a malformed match stream");
		return matches;
	};
	const maxPatternLength = encoded.reduce((maximum, pattern) => Math.max(maximum, pattern.length), 0);
	const createStream = () => {
		if(machine.disposed) throw new Error("Matcher has been disposed");
		let carry = new Uint8Array(0);
		let consumed = 0;
		/**
		 * Scan one chunk while retaining the bounded suffix needed for boundary matches.
		 *
		 * @param {string | Uint8Array} value Next stream chunk.
		 * @returns {Uint32Array} Match triples ending in this chunk.
		 */
		const push = value => {
			if(machine.disposed) throw new Error("Matcher has been disposed");
			const chunk = normalizeBytes(value, "chunk");
			if(consumed + chunk.length > 0xffff_ffff)
				throw new RangeError("Stream positions exceed the Uint32 match format; reset the stream");
			const combined = new Uint8Array(carry.length + chunk.length);
			combined.set(carry); combined.set(chunk, carry.length);
			const raw = scanBytes(combined);
			const kept = [];
			for(let index = 0; index < raw.length; index += 3)
				if(raw[index + 2] > carry.length) kept.push(raw[index], raw[index + 1] + consumed - carry.length,
					raw[index + 2] + consumed - carry.length);
			consumed += chunk.length;
			carry = combined.slice(Math.max(0, combined.length - maxPatternLength + 1));
			return Uint32Array.from(kept);
		};
		/** Reset stream position and retained suffix. */
		const reset = () => { carry = new Uint8Array(0); consumed = 0; };
		return { push, reset };
	};
	const dispose = () => machine.dispose();
	return {
		patterns: encoded.map(bytes => bytes.slice())
		, scanBytes
		, createStream
		, dispose
	};
};

/**
 * Convert a flat result into ergonomic match records.
 *
 * @param {Uint32Array} result Flat `(pattern, start, stop)` triples.
 * @returns {Array<{pattern: number, start: number, stop: number}>} Match records.
 */
export const unpackMatches = result => {
	if(!(result instanceof Uint32Array) || result.length % 3 !== 0) throw new TypeError("result must contain match triples");
	const matches = [];
	for(let index = 0; index < result.length; index += 3)
		matches.push({ pattern: result[index], start: result[index + 1], stop: result[index + 2] });
	return matches;
};

/** Resolve after the compiled Lean runtime is initialized. */
export const ready = loadModule;
