/**
 * Node adapter for explicitly selected copies. Never read a host property
 * before checking its own descriptor. Reject proxies before reflection.
 *
 * @file
 */
import { types } from "node:util";
import { runtime } from "./internal/runtime.mjs";
import { assertNestedTree, assertTreeEntries } from "./internal/validators.mjs";

const check = (ok, detail) => {
	if(!ok) throw new TypeError(detail);
};
const exact = key => {
	check(typeof key === "string" && key.isWellFormed(), "Expected a Unicode scalar key");
	return key;
};
const compare = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b));
const data = (owner, key) => {
	const d = Object.getOwnPropertyDescriptor(owner, key);
	check(d?.enumerable && Object.hasOwn(d, "value"), "Expected own enumerable data");
	return d.value;
};
const plain = value => {
	check(value && typeof value === "object" && !types.isProxy(value)
		&& [null, Object.prototype].includes(Object.getPrototypeOf(value)), "Expected plain object");
};
const array = value => {
	check(!types.isProxy(value) && Array.isArray(value) && Object.getPrototypeOf(value) === Array.prototype
		&& value.length <= 262144 && Reflect.ownKeys(value).length === value.length + 1, "Expected closed array");
	return value.length;
};

// Traverse using descriptors first. The generated shape validators then see
// only plain non-proxy own data and enforce the type at every occurrence.
const validateData = root => {
	let remaining = 262144;
	const visit = (value, depth) => {
		check(depth <= 128 && --remaining >= 0, "Copy budget exceeded");
		if(value === null || typeof value !== "object")
		{
			check(typeof value === "bigint" || typeof value === "string", "Invalid tree data");
			return;
		}
		check(!types.isProxy(value), "Proxy rejected");
		if(Array.isArray(value))
		{
			const length = array(value);
			for(let i = 0; i < length; ++i) visit(data(value, i), depth + 1);
			return;
		}
		plain(value);
		for(const key of Reflect.ownKeys(value)) visit(data(value, exact(key)), depth + 1);
	};
	visit(root, 0);
};

/**
 * A host-only index over already typed values. A missing key has no
 * value field. Stored undefined and null remain present.
 *
 * @param pairs - Dense array of exact string pairs.
 * @param ordered - Require a canonical result from Lean.
 */
function index(pairs, ordered)
{
	const length = array(pairs), keys = new Set(), rows = [];
	for(let i = 0; i < length; ++i)
	{
		const pair = data(pairs, i);
		check(array(pair) === 2, "Expected pair");
		const key = exact(data(pair, 0));
		check(!keys.has(key), "Duplicate dictionary key");
		if(ordered && i) check(compare(rows.at(-1)[0], key) < 0, "Noncanonical result");
		keys.add(key);
		rows.push(Object.freeze([key, data(pair, 1)]));
	}
	if(!ordered) rows.sort(([a], [b]) => compare(a, b));
	const object = Object.create(null);
	for(const [key, value] of rows) object[key] = value;
	const lookup = key => Object.hasOwn(object, exact(key)) ? { found: true, value: object[key] } : { found: false };
	return Object.freeze({ entries: Object.freeze(rows), lookup, object: Object.freeze(object) });
}

/**
 * Create a lookup index without converting its values.
 *
 * @param pairs - Dense string and value tuples.
 */
export const dictionary = pairs => index(pairs, false);
/**
 * Read a closed set of own data properties.
 *
 * @param object - Plain host dictionary.
 */
export const fromObject = object => {
	plain(object);
	return dictionary(Reflect.ownKeys(object).map(key => [exact(key), data(object, key)]));
};

const flat = (name, value) => {
	validateData(value);
	assertTreeEntries(value, name);
	const result = runtime.call("lean:Selected." + name, [value]);
	assertTreeEntries(result, name);
	return index(result.pairs, true);
};
const nested = (name, value) => {
	validateData(value);
	assertNestedTree(value, name);
	const result = runtime.call("lean:Selected." + name, [value]);
	assertNestedTree(result, name);
	const convert = node => node.kind === "leaf" ? node : {
		kind: "branch"
		, children: index(node.children.pairs.map(([k, t]) => [k, convert(t)]), true)
	};
	return convert(result);
};

/**
 * Copy through the standard String hash instances.
 *
 * @param value - Unchecked tree pairs.
 */
export const hashTrees = value => flat("hashTrees", value);
/**
 * Copy through both checked Entries adapters.
 *
 * @param value - Unchecked tree pairs.
 */
export const entryTrees = value => flat("entryTrees", value);
/**
 * Select children at every recursive branch.
 *
 * @param value - Ordinary nested tree.
 */
export const nestedTrees = value => nested("nestedTrees", value);
/**
 * Exercise duplicate output rejection at the root.
 *
 * @param value - Valid tree pairs.
 */
export const badEntries = value => flat("badEntries", value);
/**
 * Exercise duplicate output rejection below the root.
 *
 * @param value - Valid nested tree.
 */
export const badNested = value => nested("badNested", value);
