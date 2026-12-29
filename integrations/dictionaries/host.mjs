/** @file Reference host conversion at a declared string dictionary boundary. */

/**
 * Read own data without executing getters supplied by the caller.
 *
 * @param {object} owner Dictionary or entry.
 * @param {string} key Required property.
 * @returns {unknown} Stored value.
 */
function data(owner, key)
{
	const field = Object.getOwnPropertyDescriptor(owner, key);
	if(!field || !Object.hasOwn(field, "value") || !field.enumerable)
		throw new TypeError("Expected an enumerable data property");
	return field.value;
}

/**
 * Require Unicode scalar text before UTF-8 encoding can replace lone surrogates.
 *
 * @param {unknown} key Candidate key.
 * @returns {string} Unmodified spelling.
 */
function text(key)
{
	if(typeof key !== "string" || !key.isWellFormed()) throw new TypeError("Expected an exact string key");
	return key;
}

/**
 * Decode explicitly projected entries. The value decoder runs only after key checks.
 *
 * @template T
 * @param {unknown} entries Ordered pairs supplied by the selected Lean adapter.
 * @param {(value: unknown) => T} decode Decode one value using its declared type.
 * @returns {Record<string, T>} Own data on a null prototype.
 */
export function fromEntries(entries, decode)
{
	if(!Array.isArray(entries) || Reflect.ownKeys(entries).length !== entries.length + 1)
		throw new TypeError("Expected a closed array of entries");
	const keys = new Set();
	const pairs = [];
	for(let i = 0; i < entries.length; i++)
	{
		const pair = data(entries, String(i));
		if(!Array.isArray(pair) || pair.length !== 2 || Reflect.ownKeys(pair).length !== 3)
			throw new TypeError("Expected a dictionary pair");
		const key = text(data(pair, "0"));
		if(keys.has(key)) throw new TypeError("Duplicate dictionary key " + JSON.stringify(key));
		keys.add(key);
		pairs.push({ key, value: data(pair, "1") });
	}
	/** @type {Record<string, T>} */
	const result = Object.create(null);
	for(const { key, value } of pairs) result[key] = decode(value);
	return result;
}

/**
 * Order by scalar value, matching Lean String comparison even outside the BMP.
 *
 * @param {string} left First valid key.
 * @param {string} right Second valid key.
 */
function compare(left, right)
{
	for(let i = 0; i < left.length && i < right.length;)
	{
		const a = left.codePointAt(i), b = right.codePointAt(i);
		if(a === undefined || b === undefined) throw new TypeError("Invalid key offset");
		if(a !== b) return a - b;
		i += a > 65535 ? 2 : 1;
	}
	return left.length - right.length;
}

/**
 * Encode a dictionary in canonical order. JS enumeration reorders integer-like keys.
 *
 * @template T
 * @param {unknown} value Plain host object.
 * @param {(value: unknown) => T} encode Encode one value using its declared type.
 * @returns {Array<[string, T]>} Canonical entries.
 */
export function toEntries(value, encode)
{
	if(!value || typeof value !== "object" || Array.isArray(value)
		|| ![null, Object.prototype].includes(Object.getPrototypeOf(value)))
		throw new TypeError("Expected a plain dictionary");
	const keys = Reflect.ownKeys(value).map(text).sort(compare);
	const values = keys.map(key => data(value, key));
	return keys.map((key, i) => [key, encode(values[i])]);
}
