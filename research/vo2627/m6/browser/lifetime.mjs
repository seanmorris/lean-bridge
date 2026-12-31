/**
 * Each binding instance has a private collection of owners. A child keeps
 * one installed lease under its anchor. Only explicit retain creates a new
 * owner. Each read rechecks the underlying component before using a cache.
 *
 * @file
 */

const index = value => {
	if(!Number.isSafeInteger(value) || value < 0) throw new RangeError("Expected a nonnegative safe index");
	return BigInt(value);
};
const text = value => {
	if(typeof value !== "string" || !value.isWellFormed()) throw new TypeError("Expected a scalar string");
	return value;
};
const unwrap = result => {
	if(Object.hasOwn(result, "error")) throw new TypeError(result.error);
	if(!Object.hasOwn(result, "ok")) throw new Error("Missing result");
	return result.ok;
};
const remember = value => {
	if(["bool", "null", "float"].includes(value.kind)) return true;
	if(value.kind === "str") return value.s.length <= 128;
	return value.kind === "int" && value.n >= -(1n << 63n) && value.n < (1n << 63n);
};

/**
 * Bind the generated operations to one already installed Wasm component.
 *
 * @param api - Component namespace.
 * @param surface - Generated factories for this selection.
 */
export function bind(api, surface)
{
	const records = new WeakMap(), owners = new Set();
	let retired = false, leases = 0, hits = 0;
	const active = () => {
		if(retired) throw new ReferenceError("Retired session");
	};
	const use = value => {
		active();
		const record = records.get(value);
		if(!record) throw new TypeError("Foreign View");
		if(record.owner.closed || record.handle.disposed) throw new ReferenceError("Expired View");
		return record;
	};
	const release = owner => {
		if(owner.closed) return false;
		owner.closed = true;
		owners.delete(owner);
		const errors = [];
		for(const record of owner.items.reverse())
		{
			try
			{ record.handle.dispose(); }
			catch(error)
			{ errors.push(error); }
			record.cache.clear();
			record.handle = null;
			--leases;
		}
		owner.items.length = 0;
		if(errors.length) throw new AggregateError(errors, "View disposal failed");
		return true;
	};
	const start = factory => {
		active();
		const owner = { closed: false, items: [] };
		owners.add(owner);
		try
		{ return factory(owner); }
		catch(error)
		{
			release(owner);
			throw error;
		}
	};
	const register = (owner, handle) => {
		const record = { owner, handle, cache: new Map() };
		owner.items.push(record);
		++leases;
		return record;
	};
	const wrap = (owner, handle, owned) => {
		const record = register(owner, handle);
		const view = surface.view(ops, () => view);
		view.retain = () => start(fresh => wrap(fresh, use(view).handle.retain(), true));
		if(owned) view.dispose = () => release(owner);
		records.set(view, record);
		return Object.freeze(view);
	};
	const own = create => start(owner => wrap(owner, create(), true));
	const scope = (owner, resource) => {
		const borrowed = wrap(owner, resource, false);
		return Object.freeze({
			primary: () => {
				use(borrowed);
				return borrowed;
			}
			, dispose: () => release(owner)
		});
	};
	const ops = {
		open: bundle => start(owner => scope(owner, surface.primary(api, bundle)))
		, make: (serial, label) => start(owner => {
			const ticket = register(owner, surface.construct(api, serial, text(label)));
			const bundle = register(owner, surface.bundle(api, ticket.handle));
			return scope(owner, surface.primary(api, bundle.handle));
		})
		, parse: input => own(() => unwrap(surface.construct(api, text(input))))
		, read: (view, name, call) => {
			const { handle, cache } = use(view);
			if(cache.has(name))
			{
				++hits;
				return structuredClone(cache.get(name));
			}
			const copy = call(api, handle);
			if(name === "snapshot" ? remember(copy) : name === "size" || name === "kind")
				cache.set(name, structuredClone(copy));
			return copy;
		}
		, child: (view, name, arg, call) => {
			const { owner, handle, cache } = use(view);
			const key = name === "get" ? text(arg) : index(arg);
			if(!cache.has(name)) cache.set(name, { found: new Map() });
			const slot = cache.get(name);
			if(slot.found.has(key))
			{
				const child = slot.found.get(key);
				use(child);
				++hits;
				return child;
			}
			if(slot.missing === key)
			{
				++hits;
				return undefined;
			}
			const value = call(api, handle, key);
			if(value.tag === "none")
			{
				if(typeof key !== "string" || key.length <= 128) slot.missing = key;
				return undefined;
			}
			if(value.tag !== "some") throw new Error("Invalid child");
			const child = wrap(owner, value.value, false);
			slot.found.set(key, child);
			return child;
		}
		, edit: (view, name, arg, next, call) => own(() => {
			const key = name === "withKey" ? text(arg) : index(arg);
			return unwrap(call(api, use(view).handle, key, use(next).handle));
		})
		, unwrap
	};
	const stats = () => ({ owners: owners.size, leases, hits, retired });
	const close = () => {
		if(retired) return false;
		retired = true;
		const errors = [];
		for(const owner of owners)
		{
			try
			{ release(owner); }
			catch(error)
			{ errors.push(error); }
		}
		if(errors.length) throw new AggregateError(errors, "Shutdown failed");
		return true;
	};
	return Object.freeze({ ...surface.roots(ops), stats, close });
}
