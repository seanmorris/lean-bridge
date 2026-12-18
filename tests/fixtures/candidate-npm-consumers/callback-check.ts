// Shared by two independent strict consumers; no package internals.
function same(a: unknown, b: unknown): boolean {
	if (Object.is(a, b)) return true;
	if (typeof a !== "object" || a === null || typeof b !== "object" || b === null ||
		Array.isArray(a) !== Array.isArray(b) || (a instanceof Uint8Array) !== (b instanceof Uint8Array)) return false;
	const keys = Object.keys(a).sort(), other = Object.keys(b).sort();
	return keys.length === other.length && keys.every((key,i) => key === other[i] &&
		same((a as Record<string,unknown>)[key], (b as Record<string,unknown>)[key]));
}
function rejects(call: () => unknown, name: string): void {
	try { call(); } catch { return; }
	throw new Error("expected rejection: " + name);
}
export const observations: { name: string; valid: number; invalidInput: boolean; invalidReply: boolean }[] = [];
export function exercise<T>(name: string, call: (value: T, cb: (value: T) => T) => T, values: readonly T[]): void {
	let calls = 0;
	const roundTrip = (value: T) => {
		const before = calls;
		const result = call(value, input => {
			++calls;
			if (!same(value,input)) throw new Error(name + " callback argument");
			return input;
		});
		if (calls !== before + 1 || !same(value,result)) throw new Error(name + " callback or export result");
	};
	for (const value of values) roundTrip(value);
	const before = calls;
	// Bypass the static type here only to exercise validation at the public runtime boundary.
	rejects(() => call(null as T, input => { ++calls; return input; }), name + " malformed argument");
	if (calls !== before) throw new Error(name + " invoked the callback on malformed input");
	rejects(() => call(values[0], () => null as T), name + " malformed callback result");
	roundTrip(values[0]); // A rejected call must leave the package usable.
	observations.push({name,valid: values.length,invalidInput: true,invalidReply: true});
}
