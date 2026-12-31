/** @file Encode package values using the native YAML oracle format, preserving float bits. */

const bits = value => {
	const view = new DataView(new ArrayBuffer(8));
	view.setFloat64(0, value);
	return view.getBigUint64(0).toString();
};

/**
 * Write a typed value the way expected.json records one, so the two can be compared as text.
 *
 * @param value Typed value from the package.
 */
function neutral(value)
{
	switch(value.kind)
	{
		case "null": return null;
		case "bool": return value.b;
		case "int": return { int: value.n.toString() };
		case "float": return { float: value.f.kind === "finite" ? bits(value.f.f) : value.f.kind === "nan" ? "nan" : value.f.positive ? "inf" : "-inf" };
		case "str": return value.s;
		case "seq": return value.items.map(neutral);
		case "map": return { map: value.pairs.map(([key, item]) => [neutral(key), neutral(item)]) };
		default: throw new TypeError("Unexpected kind " + value.kind);
	}
}
/**
 * Compare a text outcome with the recorded success or error.
 *
 * @param result - Result of normalize or canonical.
 */
export const text = result => Object.hasOwn(result, "ok") ? ["ok", result.ok] : ["error", result.error];
/**
 * Encode all documents in a typed outcome.
 *
 * @param result - Result of parse.
 */
export const typed = result => Object.hasOwn(result, "ok") ? ["ok", result.ok.map(neutral)] : ["error", result.error];
