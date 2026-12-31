/** @file Promise-based access to a dedicated YAML View worker. */
import { rememberScalar } from "./read-cache.mjs";

/**
 * Own one Worker for the lifetime of this connection. Cancellation during a
 * synchronous Lean call requires terminating it and invalidating all leases.
 *
 * @param worker - Dedicated browser Worker or Node worker thread.
 * @param options - Connection defaults.
 * @param options.timeoutMs - Maximum duration for each round trip.
 */
export function connectYamlViews(worker, { timeoutMs = 30000 } = {})
{
	if(!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0 || timeoutMs > 2147483647)
		throw new RangeError("Invalid YAML worker timeout");
	const pending = new Map(), records = new WeakMap();
	let last = 0, stopped = false, closing;
	let reads = new WeakMap();
	const retire = error => {
		if(stopped) return;
		stopped = true;
		reads = new WeakMap();
		for(const call of pending.values()) call.finish(error);
		worker.terminate();
	};
	const receive = data => {
		const call = pending.get(data?.id);
		if(!call) return retire(new Error("Unexpected YAML worker reply"));
		if(data.error)
		{
			const ErrorType = new Map([["TypeError", TypeError], ["ReferenceError", ReferenceError], ["RangeError", RangeError]]).get(data.error.name);
			if(!ErrorType) return retire(new Error(data.error.message));
			call.finish(new ErrorType(data.error.message));
		}
		else call.finish(null, data.value);
	};
	const fail = () => retire(new Error("YAML worker stopped"));
	if(worker.addEventListener)
	{
		worker.addEventListener("message", event => receive(event.data));
		worker.addEventListener("error", fail);
		worker.addEventListener("messageerror", fail);
	}
	else
	{
		worker.on("message", receive);
		worker.on("messageerror", fail);
		worker.on("error", fail);
		worker.on("exit", fail);
	}
	const call = (op, target, argument, replacement, signal) => new Promise((resolve, reject) => {
		if(stopped || closing) throw new ReferenceError("Closed YAML worker");
		signal?.throwIfAborted();
		const id = ++last;
		const abort = () => retire(signal.reason || new DOMException("Call aborted", "AbortError"));
		const timer = setTimeout(() => retire(new DOMException("YAML worker timed out", "TimeoutError")), timeoutMs);
		const finish = (error, result) => {
			clearTimeout(timer);
			signal?.removeEventListener("abort", abort);
			pending.delete(id);
			if(error) reject(error);
			else resolve(result);
		};
		pending.set(id, { finish });
		signal?.addEventListener("abort", abort, { once: true });
		try
		{ worker.postMessage({ id, op, target, argument, replacement }); }
		catch(error)
		{ finish(error); }
	});
	const live = view => {
		const record = records.get(view);
		if(!record) throw new TypeError("Expected a View from this YAML worker");
		if(stopped || closing || record.owner.closed) throw new ReferenceError("Expired YAML View");
		return record.id;
	};
	const wrap = (id, parent) => {
		if(id === undefined) return undefined;
		const owner = parent ?? { closed: false };
		const invoke = async (op, arg, replacement, options) =>
			call(op, live(view), arg, replacement, options?.signal);
		const slotsFor = target => {
			let cache = reads.get(owner);
			if(!cache) reads.set(owner, cache = new Map());
			let slots = cache.get(target);
			if(!slots) cache.set(target, slots = Object.create(null));
			return slots;
		};
		const read = async (op, options) => {
			const target = live(view);
			const signal = options?.signal;
			signal?.throwIfAborted();
			const slots = slotsFor(target);
			if(slots[op] !== undefined)
				return op === "snapshot" ? structuredClone(slots.snapshot) : slots[op];
			const value = await call(op, target, undefined, undefined, signal);
			if(op === "snapshot") rememberScalar(slots, value);
			else slots[op] = value;
			return value;
		};
		const child = async (op, arg, options) => {
			const target = live(view);
			const signal = options?.signal;
			signal?.throwIfAborted();
			const slots = slotsFor(target);
			const slot = slots[op] ??= { hits: new Map(), miss: undefined };
			const cached = slot.hits.get(arg);
			if(cached !== undefined || (arg !== undefined && slot.miss === arg)) return cached;

			// Do not share pending calls. Each caller keeps its own abort signal.
			const childId = await call(op, target, arg, undefined, signal);
			if(childId === undefined)
			{
				if(typeof arg !== "string" || arg.length <= 128) slot.miss = arg;
				return undefined;
			}
			if(!slot.hits.has(arg)) slot.hits.set(arg, wrap(childId, owner));
			return slot.hits.get(arg);
		};
		const edit = async (op, arg, other, options) => wrap(await invoke(op, arg, live(other), options));
		/**
		 * Borrow entries in source order.
		 *
		 * @param options - Optional cancellation signal for this traversal.
		 */
		async function* entries(options)
		{
			const length = await view.size(options);
			const mapping = await view.kind(options) === "map";
			for(let i = 0; i < length; ++i)
				yield [mapping ? await view.keyAt(i, options) : i, await view.at(i, options)];
		}
		const view = {
			kind: options => read("kind", options)
			, size: options => read("size", options)
			, snapshot: options => read("snapshot", options)
			, at: (index, options) => child("at", index, options)
			, keyAt: (index, options) => child("keyAt", index, options)
			, get: (key, options) => child("get", key, options)
			, entries
			, retain: async options => wrap(await invoke("retain", undefined, undefined, options))
			, withKey: (key, other, options) => edit("withKey", key, other, options)
			, withIndex: (index, other, options) => edit("withIndex", index, other, options)
		};
		if(!parent) Object.defineProperty(view, "dispose", { value: async () => {
			if(owner.closed) return false;
			owner.closed = true;
			reads.delete(owner);
			return call("dispose", id);
		} });
		records.set(view, { id, owner });
		return Object.freeze(view);
	};
	return Object.freeze({
		parse: async (input, options) => wrap(await call("parse", undefined, input, undefined, options?.signal))
		, close: () => {
			if(stopped) return Promise.resolve(false);
			closing ??= call("close").finally(fail);
			return closing;
		}
	});
}
