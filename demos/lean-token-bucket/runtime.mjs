/**
 * Stateful generic credit/tick API for the compiled Lean token bucket.
 *
 * @file
 */

import { packageLoader } from "../shared/package-loader.mjs";
const loadModule = packageLoader("./runtime/lean-token-bucket.mjs", import.meta.url);
import { pack, unpack, some, session } from "../shared/packed-words.mjs";

const MAX_UINT32 = 0xffff_ffff;
const MAX_OPERATIONS = 1_000_000;
const RECORD_WORDS = 7;

/** Initialize the generated package. */
export const initRuntime = () => loadModule();

const unsigned = (value, name) => {
	if(!Number.isInteger(value) || value < 0 || value > MAX_UINT32)
		throw new RangeError(`${name} must be an unsigned 32-bit integer`);
	return value;
};
const configChecked = ({ capacity, rate, now = 0 }) => ({
	capacity: unsigned(capacity, "capacity")
	, rate: unsigned(rate, "rate")
	, now: unsigned(now, "now")
});
const operationsChecked = operations => {
	if(!(operations instanceof Uint32Array)) throw new TypeError("operations must be a Uint32Array");
	if(operations.length % 2 || operations.length / 2 > MAX_OPERATIONS)
		throw new RangeError("operations must contain at most 1,000,000 [timestamp, cost] pairs");
	return operations;
};
// Keep each copy under the generated runtime's 16 MiB per-call limit.
const PAGE_WORDS = 500_000 * RECORD_WORDS;
const readOutcome = api => (state, words) => {
	if(words <= PAGE_WORDS) return api.outcome(state);
	const bytes = new Uint8Array(words * 4);
	for(let i = 0; i < words; i += PAGE_WORDS)
	{
		const page = api.page(state, i);
		if(page.length !== Math.min(words - i, PAGE_WORDS) * 4) throw new Error("Invalid trace page");
		bytes.set(page, i * 4);
	}
	return bytes;
};

const parse = wire => {
	if(wire[0] > 2 || wire[5] > 1) throw new Error("Invalid Lean token-bucket result");
	return {
		status: ["allowed", "throttled", "clock-regression"][wire[0]]
		, allowed: wire[0] === 0
		, tokens: wire[1], timestamp: wire[2], available: wire[3], refilled: wire[4]
		, retryAfter: wire[5] ? wire[6] : null
	};
};

/**
 * Create an independent bucket, initially full, in generic integer credits/ticks.
 *
 * @param configuration Capacity, refill rate per tick, and optional initial timestamp.
 * @returns {Promise<object>} Synchronous request, advance, snapshot, run, and dispose methods.
 */
export const createBucket = async configuration => {
	const { capacity, rate, now } = configChecked(configuration);
	const api = await loadModule();
	const { live, advance, dispose } = session(api, api.create(capacity, rate, now), "Token bucket");
	const request = (timestamp, cost) => parse(advance(
		api.request(live(), unsigned(timestamp, "timestamp"), unsigned(cost, "cost")), RECORD_WORDS
	));
	const snapshot = () => {
		const [tokens, timestamp] = unpack(api.snapshot(live()));
		return { tokens, timestamp };
	};
	const run = operations => {
		const next = some(api.applyTrace(live(), pack(operationsChecked(operations))));
		return advance(next, operations.length / 2 * RECORD_WORDS, readOutcome(api));
	};
	return { request, advance: timestamp => request(timestamp, 0), snapshot, run, dispose };
};

/**
 * Snapshot a trace for repeated independent runs from a full initial bucket.
 *
 * @param configuration Capacity, rate, optional initial time, and timestamp/cost pairs.
 * @returns {Promise<(() => Uint32Array) & {dispose: () => void}>} Repeatable trace with disposal.
 */
export const prepareTrace = async configuration => {
	const { capacity, rate, now } = configChecked(configuration);
	const bytes = pack(operationsChecked(configuration.operations));
	const words = bytes.length / 4 / 2 * RECORD_WORDS;
	const api = await loadModule();
	const trace = some(api.prepare(capacity, rate, now, bytes));
	const run = () => {
		if(trace.disposed) throw new Error("Trace has been disposed");
		if(words > PAGE_WORDS)
		{
			const state = api.evaluate(trace);
			try
			{ return unpack(readOutcome(api)(state, words)); }
			finally
			{ state.dispose(); }
		}
		const wire = unpack(api.replay(trace));
		if(wire.length !== words) throw new Error("Invalid Lean trace result");
		return wire;
	};
	run.dispose = () => trace.dispose();
	return run;
};
