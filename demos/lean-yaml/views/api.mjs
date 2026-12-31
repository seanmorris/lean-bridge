/** @file JavaScript companion for the installed owned Lean YAML package. */
import { viewScopes } from "../../shared/view-scope.mjs";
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
	const { start, publish, live, reuse, retain, close } = viewScopes("YAML");
	const handle = view => live(view).handle;

	// Children already live until their owner closes. Index those same leases
	// by parent, operation and argument. Keep at most one miss per operation.
	const borrow = (view, op, arg) => {
		const { owner, handle: parent, cache: children } = live(view);
		const slot = children[op] ??= { hits: new Map(), miss: undefined };
		const cached = slot.hits.get(arg);
		if(cached !== undefined) return reuse(cached);
		if(arg !== undefined && slot.miss === arg) return undefined;
		const result = op === "get" ? unwrap(api.lookup(parent, arg)) : api[op](parent, index(arg));
		const lease = optional(result);
		const child = lease === undefined ? undefined : wrap(owner, lease);
		if(child !== undefined) slot.hits.set(arg, child);
		else if(typeof arg !== "string" || arg.length <= 128) slot.miss = arg;
		return child;
	};

	// The owned ABI authenticates the runtime slot and generation on every call.
	const wrap = (owner, resource, root = false) => publish(owner, resource, () => {
		/** A borrowed subtree tied to one root. */
		class BorrowedView
		{
			/** Read the selected constructor. */
			get kind()
			{
				const { handle: h, cache } = live(view);
				return cache.kind ??= api.kind(h);
			}
			/** Count children. */
			get size()
			{
				const { handle: h, cache } = live(view);
				return cache.size ??= Number(api.size(h));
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
				const { handle: h, cache } = live(view);
				if(cache.snapshot) return structuredClone(cache.snapshot);
				const value = api.snapshot(h);
				rememberScalar(cache, value);
				return value;
			}
			/** Keep a separate owner after the original root closes. */
			retain() { return retain(view, own); }
			/**
			 * Return a new mapping owned by the caller.
			 *
			 * @param key Exact key text.
			 * @param replacement Live value in the same runtime.
			 */
			withKey(key, replacement) { return start(next => own(next, unwrap(api.withKey(handle(view), key, handle(replacement))))); }
			/**
			 * Return a new sequence owned by the caller.
			 *
			 * @param i Position to replace.
			 * @param replacement Live value in the same runtime.
			 */
			withIndex(i, replacement) { return start(next => own(next, unwrap(api.withIndex(handle(view), index(i), handle(replacement))))); }
		}
		Object.freeze(BorrowedView.prototype);
		const view = new BorrowedView();
		if(root) Object.defineProperty(view, "dispose", { value: () => close(owner) });
		return view;
	});
	const own = (owner, resource) => wrap(owner, resource, true);
	return Object.freeze({
		/**
		 * Parse directly into a Lean resource.
		 *
		 * @param input YAML stream text.
		 */
		parse(input) {
			return start(owner => {
				const result = api.openStream(input);
				const stream = Object.hasOwn(result, "ok") ? wrap(owner, result.ok) : undefined;
				return Object.freeze({
					/** Borrow the document array or throw the parse error. */
					unwrap() {
						if(owner.closed) throw new ReferenceError("Expired YAML result");
						return stream === undefined ? unwrap(result) : reuse(stream);
					}
					, dispose: () => close(owner)
				});
			});
		}
	});
}
