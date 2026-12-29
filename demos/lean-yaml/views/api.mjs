/** @file JavaScript companion for the installed owned Lean YAML package. */

const unwrap = result => {
	if(Object.hasOwn(result, "error")) throw new TypeError(result.error);
	return result.ok;
};
const optional = result => result.tag === "none" ? undefined : result.value;
const index = i => {
	if(!Number.isSafeInteger(i) || i < 0) throw new RangeError("Expected a nonnegative safe index");
	return BigInt(i);
};

/**
 * Bind one instance of the installed package. Every borrowed child uses an
 * actual Lean resource and expires when the owner closes. No JS tree is kept.
 *
 * @param api Initialized owned npm package.
 */
export function yamlViews(api)
{
	const records = new WeakMap();
	const live = view => {
		const record = records.get(view);
		if(!record) throw new TypeError("Expected a YAML View from this runtime");
		if(record.owner.closed || record.handle.disposed) throw new ReferenceError("Expired YAML View");
		return record;
	};
	const handle = view => live(view).handle;
	const ownerOf = () => ({ leases: new Set(), closed: false });
	const close = owner => {
		if(owner.closed) return false;
		owner.closed = true;
		let failure;
		for(const resource of owner.leases)
		{
			try
			{ resource.dispose(); }
			catch(error)
			{ failure ??= error; }
		}
		owner.leases.clear();
		if(failure) throw failure;
		return true;
	};

	// The owned ABI authenticates the runtime slot and generation on every call.
	const wrap = (resource, owner, root = false) => {
		if(resource === undefined) return undefined;
		owner.leases.add(resource);
		/** A borrowed subtree tied to one root. */
		class BorrowedView
		{
			/** Read the selected constructor. */
			get kind() { return api.kind(handle(view)); }
			/** Count children. */
			get size() { return Number(api.size(handle(view))); }
			/**
			 * Borrow the item or mapping value at a position.
			 *
			 * @param i Zero-based index.
			 */
			at(i) { return wrap(optional(api.child(handle(view), index(i))), owner); }
			/**
			 * Borrow a mapping key, including a complex key.
			 *
			 * @param i Zero-based position.
			 */
			keyAt(i) { return wrap(optional(api.keyAt(handle(view), index(i))), owner); }
			/**
			 * Look up a unique scalar key through Lean.
			 *
			 * @param key Exact key text.
			 */
			get(key) { return wrap(optional(unwrap(api.lookup(handle(view), key))), owner); }
			/** Iterate over key and value Views in source order. */
			*entries()
			{
				const n = view.size, mapping = view.kind === "map";
				for(let i = 0; i < n; i++) yield [mapping ? view.keyAt(i) : i, view.at(i)];
			}
			/** Decode a detached typed copy of this subtree. */
			snapshot() { return api.snapshot(handle(view)); }
			/** Keep a separate owner after the original root closes. */
			retain() { return own(handle(view).retain()); }
			/**
			 * Return a new mapping owned by the caller.
			 *
			 * @param key Exact key text.
			 * @param replacement Live value in the same runtime.
			 */
			withKey(key, replacement) { return own(unwrap(api.withKey(handle(view), key, handle(replacement)))); }
			/**
			 * Return a new sequence owned by the caller.
			 *
			 * @param i Position to replace.
			 * @param replacement Live value in the same runtime.
			 */
			withIndex(i, replacement) { return own(unwrap(api.withIndex(handle(view), index(i), handle(replacement)))); }
		}
		const view = new BorrowedView();
		if(root) Object.defineProperty(view, "dispose", { value: () => close(owner) });
		Object.freeze(view);
		records.set(view, { owner, handle: resource });
		return view;
	};
	const own = resource => wrap(resource, ownerOf(), true);
	return Object.freeze({
		/**
		 * Parse directly into a Lean resource.
		 *
		 * @param input YAML stream text.
		 */
		parse(input) {
			const result = api.openStream(input);
			const owner = ownerOf();
			if(Object.hasOwn(result, "ok")) owner.leases.add(result.ok);
			return Object.freeze({
				/** Borrow the document array or throw the parse error. */
				unwrap() {
					if(owner.closed) throw new ReferenceError("Expired YAML result");
					return wrap(unwrap(result), owner);
				}
				, /** Release the stream and all borrowed children. */
				dispose() { return close(owner); }
			});
		}
	});
}
