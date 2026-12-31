/**
 * One connection per dedicated Worker. Only the worker possesses Wasm
 * handles. The page keeps local capabilities for numbered, scoped results.
 *
 * @file
 */
const stale = () => new ReferenceError("Expired worker View");
const requireValue = ok => {
	if(!ok) throw new TypeError("Invalid worker operation");
};
const authenticated = (table, kind, op) => {
	requireValue(Object.hasOwn(table, kind) && Object.hasOwn(table[kind], op));
	return table[kind][op];
};
const scalar = value => ["string", "number", "bigint"].includes(typeof value);
const nextKind = result => result === "optional" ? "view" : result;
const types = { ReferenceError, RangeError, TypeError, Error };

/**
 * Expose the checked surface to a single originator. IDs are never reused
 * within a session. All borrows disappear with their original owner.
 *
 * @param identity - Admitted release identity.
 * @param table - Allowed method and result types by receiver.
 * @param initialize - Load the installed component after attaching the listener.
 */
export function serve(identity, table, initialize)
{
	let nonce, serial = 0, last = 0, closed = false;
	const records = new Map();
	let ready;
	const borrowed = new WeakMap();
	const resolve = key => {
		const record = records.get(key);
		if(!record) throw stale();
		return record;
	};
	const expose = (receiver, kind, value) => {
		if(kind === "view" && borrowed.has(value)) return borrowed.get(value);
		if(records.size >= 4096)
		{
			if(kind !== "view") value.dispose();
			throw new RangeError("Worker handle limit");
		}
		const key = ++serial;
		const group = kind === "view" ? receiver.group : new Set();
		group.add(key);
		records.set(key, { kind, value, group });
		if(kind === "view") borrowed.set(value, key);
		return key;
	};
	const perform = ({ key, op, args }) => {
		const receiver = resolve(key);
		const [output, count] = authenticated(table, receiver.kind, op);
		requireValue(Array.isArray(args) && args.length === count);
		if(op === "withKey" || op === "withIndex")
		{
			const other = resolve(args[1]);
			requireValue(scalar(args[0]) && ["view", "owner"].includes(other.kind));
			args[1] = other.value;
		}
		else requireValue(args.every(scalar));
		const value = receiver.value[op](...args);
		if(output === "close")
		{
			closed = true;
			records.clear();
			return receiver.value.stats();
		}
		if(op === "dispose")
		{
			for(const id of receiver.group) records.delete(id);
			receiver.group.clear();
		}
		if(output === "copy" || (output === "optional" && value === undefined)) return value;
		return expose(receiver, nextKind(output), value);
	};
	// Do not lose a first request while Wasm is still instantiating.
	globalThis.onmessage = async({ data }) => {
		if(closed) return;
		const { id, key, op, token } = data;
		const envelope = { identity, token, id, key, op };
		try
		{
			requireValue(data.identity === identity && typeof token === "string" && token.length === 36);
			nonce ??= token;
			requireValue(nonce === token && id === last + 1);
			last = id;
			ready ??= initialize().then(value => records.set(0, { kind: "root", value }));
			await ready;
			const value = perform(data);
			globalThis.postMessage({ ...envelope, value });
		}
		catch(error)
		{
			globalThis.postMessage({ ...envelope, error: { name: error.name, message: error.message } });
		}
		if(closed) globalThis.close();
	};
}

/**
 * Settle only matching replies. An in-flight abort or timeout invalidates
 * the entire connection. A pre-aborted operation sends no message.
 *
 * @param worker - Dedicated endpoint opened by the caller.
 * @param identity - Expected component identity.
 * @param table - Admitted method signatures.
 * @param timeoutMs - Maximum request time including startup.
 */
export function open(worker, identity, table, timeoutMs = 30000)
{
	requireValue(Number.isSafeInteger(timeoutMs) && timeoutMs > 0 && timeoutMs <= 2147483647);
	const token = crypto.randomUUID(), pending = new Map(), records = new WeakMap(), proxies = new Map();
	let serial = 0, retired = false, closing = false;
	const retire = error => {
		if(retired) return;
		retired = true;
		worker.terminate();
		for(const job of pending.values()) job.fail(error);
		pending.clear();
		proxies.clear();
	};
	const request = (key, op, args, signal, resolve, reject) => {
		const id = ++serial;
		const cancel = () => retire(new DOMException("Request cancelled", "AbortError"));
		const timer = setTimeout(() => retire(new DOMException("Worker timed out on " + op, "TimeoutError")), timeoutMs);
		const clear = () => {
			clearTimeout(timer);
			signal?.removeEventListener("abort", cancel);
			pending.delete(id);
		};
		pending.set(id, {
			key
			, op
			, succeed: value => { clear(); resolve(value); }
			, fail: error => { clear(); reject(error); }
		});
		signal?.addEventListener("abort", cancel, { once: true });
		try
		{ worker.postMessage({ token, identity, id, key, op, args }); }
		catch(error)
		{ retire(error); }
	};
	worker.addEventListener("error", () => retire(new Error("Worker failed")));
	worker.addEventListener("messageerror", () => retire(new Error("Bad worker message")));
	worker.addEventListener("message", ({ data }) => {
		if(retired || data?.token !== token) return;
		const job = pending.get(data.id);
		if(!job) return;
		if(identity !== data.identity || job.op !== data.op || job.key !== data.key)
		{
			retire(new TypeError("Wrong worker reply"));
			return;
		}
		if(data.error)
		{
			const ErrorType = Object.hasOwn(types, data.error.name) ? types[data.error.name] : Error;
			job.fail(new ErrorType(data.error.message));
		}
		else job.succeed(data.value);
	});
	const foreign = view => {
		const record = records.get(view);
		if(!record || !["owner", "view"].includes(record.kind)) throw new TypeError("Foreign worker View");
		if(record.group.closed) throw stale();
		return record.key;
	};
	const wrap = (key, kind, anchor) => {
		requireValue(Number.isSafeInteger(key) && key >= 0);
		if(proxies.has(key)) return proxies.get(key);
		const group = kind === "view" ? anchor : { closed: false, keys: new Set() };
		const value = Object.create(null);
		const invoke = async(op, args) => {
			const [result, count] = authenticated(table, kind, op);
			if(op === "close" && (retired || closing)) return false;
			if(op === "dispose" && group.closed) return false;
			if(retired || closing || group.closed) throw stale();
			const options = args.length === count + 1 ? args.pop() : undefined;
			requireValue(args.length === count);
			const signal = options?.signal;
			if(signal !== undefined) requireValue(signal instanceof AbortSignal);
			if(signal?.aborted) throw new DOMException("Request cancelled", "AbortError");
			if(op === "withIndex" || op === "withKey") args[1] = foreign(args[1]);
			requireValue(args.every(scalar));
			if(op === "close") closing = true;
			if(op === "dispose") group.closed = true;
			const data = await new Promise((resolve, reject) => request(key, op, args, signal, resolve, reject));
			if(op === "close")
			{
				retire(stale());
				requireValue(data.retired && data.owners === 0 && data.leases === 0);
				return true;
			}
			if(op === "dispose")
			{
				for(const id of group.keys) proxies.delete(id);
				group.keys.clear();
				return data;
			}
			if(retired || (group.closed && result !== "owner")) throw stale();
			if(result === "copy" || (result === "optional" && data === undefined)) return data;
			return wrap(data, nextKind(result), group);
		};
		for(const op of Object.keys(table[kind])) value[op] = (...args) => invoke(op, args);
		records.set(value, { group, kind, key });
		proxies.set(key, value);
		group.keys.add(key);
		return Object.freeze(value);
	};
	return wrap(0, "root");
}
