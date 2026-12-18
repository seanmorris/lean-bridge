// Installed-package caller. No generated runtime or adapter internals.
import * as api from "records";

const edge: api.Primitives = {
	unit: undefined, flag: true, u8: 255, u16: 65535, u32: 0xffffffff, u64: 0xffffffffffffffffn,
	i8: -128, i16: -32768, i32: -2147483648, i64: -(1n << 63n), natural: 1n << 200n, integer: -(1n << 200n),
	f32: -0, f64: 3.25, text: "🌱\0", bytes: new Uint8Array([255, 0, 7]), char: "🌱", usize: 0xffffffff, isize: -2147483648
};
const other: api.Primitives = {
	unit: undefined, flag: false, u8: 0, u16: 0, u32: 0, u64: 0n,
	i8: 127, i16: 32767, i32: 2147483647, i64: (1n << 63n) - 1n, natural: 0n, integer: 1n << 200n,
	f32: NaN, f64: -0, text: "\uFEFF", bytes: new Uint8Array(), char: "\u{10ffff}", usize: 0, isize: 2147483647
};
const invalid: Record<keyof api.Primitives, unknown> = {
	unit: null, flag: "true", u8: "255", u16: "0", u32: "1", u64: 1,
	i8: "0", i16: "0", i32: "0", i64: 0, natural: -1n, integer: 0, f32: "0", f64: "0",
	text: 1, bytes: "bytes", char: "ab", usize: "0", isize: "0"
};
const keys = Object.keys(invalid) as (keyof api.Primitives)[];
function check(ok: boolean, message: string) { if (!ok) throw new Error(message); }
function same(actual: api.Primitives, expected: api.Primitives) {
	for (const key of keys) {
		if (key === "bytes") check(actual.bytes instanceof Uint8Array && actual.bytes.length === expected.bytes.length
			&& actual.bytes.every((b, i) => b === expected.bytes[i]), "bytes changed");
		else check(Object.is(actual[key], expected[key]), key + " changed");
	}
}
function rejects(call: () => unknown, label: string) {
	try { call(); } catch { return; }
	throw new Error(label + " should have been rejected");
}
check(api.inspect(edge) && !api.inspect(other), "Lean did not observe the boundary values");
const rows: ReadonlyArray<api.Primitives> = api.reverse([edge, other]);
check(rows.length === 2 && api.reverse([]).length === 0, "reverse length");
same(rows[0], other); same(rows[1], edge);
check(rows[1].bytes !== edge.bytes, "input byte storage escaped");
const packet: api.Packet = {
	label: "typed", values: [[edge, other], []], empty: {}, single: { value: 0xffffffffffffffffn },
	count: { value: 1n << 200n }, pair: api.make(), reversed: { second: "s", first: 2 }
};
const out = api.shuffle(packet);
check(out.label === "typed!" && out.single.value === 0n && out.count.value === (1n << 200n) + 7n, "packet value");
check(out.values.length === 2 && out.values[0].length === 0 && out.values[1].length === 2, "nested arrays");
same(out.values[1][0], other); same(out.values[1][1], edge);
const copies = api.duplicate(packet);
check(copies.length === 2 && copies[0].values !== copies[1].values, "duplicate alias");
for (const key of keys) {
	// Simulate an untyped upstream input at the public TypeScript boundary.
	const malformed = { ...edge, [key]: invalid[key] } as api.Primitives;
	rejects(() => api.inspect(malformed), key);
}
// @ts-expect-error A string is not an array of records; check the runtime rejection too.
rejects(() => api.reverse("not an array"), "array");
check(api.inspect(edge), "API did not recover after rejected inputs");
console.log(JSON.stringify({ fields: keys, rejectedFields: keys, emptyArray: true, nestedArrays: true, independentCopies: true }));
