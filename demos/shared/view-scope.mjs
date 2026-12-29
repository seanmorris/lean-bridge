/** @file Synchronous View lifetimes, private to one binding instance. */

/**
 * The installed handle checks its own anchor, generation and runtime. Keep
 * that check even when a child or its decoded data is already available.
 *
 * @param name - Domain name for diagnostics.
 */
export function viewScopes(name)
{
	const records = new WeakMap();
	const live = view => {
		const record = records.get(view);
		if(!record) throw new TypeError("Expected a " + name + " View from this runtime");
		if(record.owner.closed || record.handle.disposed) throw new ReferenceError("Expired " + name + " View");
		return record;
	};
	const reuse = view => { live(view); return view; };

	const close = owner => {
		if(owner.closed) return false;
		owner.closed = true;
		const failures = [];
		for(const record of owner.leases)
		{
			try
			{ record.handle.dispose(); }
			catch(error)
			{ failures.push(error); }
			// A caller may still hold an expired View. Drop its payload and cache.
			record.handle = record.cache = null;
		}
		owner.leases.clear();
		if(failures.length) throw failures[0];
		return true;
	};
	const start = create => {
		const owner = { leases: new Set(), closed: false };
		try
		{ return create(owner); }
		catch(error)
		{
			try
			{ close(owner); }
			catch { /* Preserve the first failure. */ }
			throw error;
		}
	};
	const publish = (owner, handle, create) => {
		try
		{
			const view = Object.freeze(create());
			if(owner.closed) throw new ReferenceError("Expired " + name + " View");
			const record = { owner, handle, cache: Object.create(null) };
			records.set(view, record);
			owner.leases.add(record);
			return view;
		}
		catch(error)
		{
			try
			{ handle.dispose(); }
			catch { /* Preserve the publication failure. */ }
			throw error;
		}
	};
	const retain = (view, wrap) => start(owner => wrap(owner, live(view).handle.retain()));
	return { start, publish, live, reuse, retain, close };
}
