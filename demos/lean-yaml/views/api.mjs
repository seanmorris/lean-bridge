/** @file JavaScript companion for the installed owned Lean YAML package. */
import { rememberScalar } from "./read-cache.mjs";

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
	const ownerOf = () => ({ leases: new Map(), closed: false });
	const close = owner => {
		if(owner.closed) return false;
		owner.closed = true;
		let failure;
		for(const resource of owner.leases.keys())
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

	// Children already live until their owner closes. Index those same leases
	// by parent, operation and argument. Keep at most one miss per operation.
	const borrow = (view, op, arg) => {
		const { owner, handle: parent } = live(view);
		const children = owner.leases.get(parent);
		const slot = children[op] ??= { hits: new Map(), miss: undefined };
		const cached = slot.hits.get(arg);
		if(cached !== undefined)
		{
			live(cached);
			return cached;
		}
		if(arg !== undefined && slot.miss === arg) return undefined;
		const result = op === "get" ? unwrap(api.lookup(parent, arg)) : api[op](parent, index(arg));
		const child = wrap(optional(result), owner);
		if(child !== undefined) slot.hits.set(arg, child);
		else if(typeof arg !== "string" || arg.length <= 128) slot.miss = arg;
		return child;
	};

	// The owned ABI authenticates the runtime slot and generation on every call.
	const wrap = (resource, owner, root = false) => {
		if(resource === undefined) return undefined;
		owner.leases.set(resource, Object.create(null));
		/** A borrowed subtree tied to one root. */
		class BorrowedView
		{
			/** Read the selected constructor. */
			get kind()
			{
				const h = handle(view);
				return owner.leases.get(h).kind ??= api.kind(h);
			}
			/** Count children. */
			get size()
			{
				const h = handle(view);
				return owner.leases.get(h).size ??= Number(api.size(h));
			}
			/**
			 * Borrow the item or mapping value at a position.
			 *
			 * @param i Zero-based index.
			 */
			at(i) { return borrow(view, "child", i); }
			/**
			 * Borrow a mapping key, including a complex key.
			 *
			 * @param i Zero-based position.
			 */
			keyAt(i) { return borrow(view, "keyAt", i); }
			/**
			 * Look up a unique scalar key through Lean.
			 *
			 * @param key Exact key text.
			 */
			get(key) { return borrow(view, "get", key); }
			/** Iterate over key and value Views in source order. */
			*entries()
			{
				const n = view.size, mapping = view.kind === "map";
				for(let i = 0; i < n; i++) yield [mapping ? view.keyAt(i) : i, view.at(i)];
			}
			/** Decode a detached typed copy of this subtree. */
			snapshot()
			{
				const h = handle(view);
				const cache = owner.leases.get(h);
				if(cache.snapshot) return structuredClone(cache.snapshot);
				const value = api.snapshot(h);
				rememberScalar(cache, value);
				return value;
			}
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
		Object.freeze(BorrowedView.prototype);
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
			if(Object.hasOwn(result, "ok")) owner.leases.set(result.ok, null);
			let stream;
			return Object.freeze({
				/** Borrow the document array or throw the parse error. */
				unwrap() {
					if(owner.closed) throw new ReferenceError("Expired YAML result");
					stream ??= wrap(unwrap(result), owner);
					live(stream);
					return stream;
				}
				, /** Release the stream and all borrowed children. */
				dispose() { return close(owner); }
			});
		}
	});
}
