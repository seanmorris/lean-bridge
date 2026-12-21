/** @file Seeded orders and a shrinking, replayable comparison of whole results. */
import { isDeepStrictEqual } from "node:util";
import { allocate } from "./host.mjs";

export const defaultSeed = 246471;
const floor = (a, b) => a / b;

/**
 * Emit one boundary condition per case, rotating through mixed and ordinary carts.
 *
 * @param seed Initial unsigned 32-bit state.
 * @param count Number of orders.
 */
export function* orders(seed, count)
{
	if((seed >>> 0) !== seed || !Number.isSafeInteger(count) || count < 1) throw new RangeError("Invalid seed or count");
	const pick = n => {
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
		return Math.floor(seed * n / 2 ** 32);
	};
	for(let i = 0; i < count; i++)
	{
		const items = Array.from({ length: 4 + pick(9) }, (_, j) => ({
			id: j * 3 + pick(3), price: BigInt(pick(10000))
			, quantity: BigInt(1 + pick(8)), eligible: pick(4) !== 0
		}));
		const order = { items, currency: "USD", discount: BigInt(1 + pick(1000)) };
		switch(i % 16)
		{
			case 1: order.discount = 0n; break;
			case 2: items.forEach(item => { item.eligible = false; }); break;
			case 3: order.discount = 0n; items.forEach(item => { item.price = 0n; }); break;
			case 4: items[0].price = 10n ** 30n; items[0].quantity = 10n ** 12n; break;
			case 5: items[0].quantity = 0n; break;
			case 6: items[1].id = items[0].id; break;
			case 7: order.currency = "usd"; break;
			case 8: items.length = 0; break;
			case 9: order.discount = items.reduce((t, l) => t + (l.eligible ? l.price * l.quantity : 0n), 0n); break;
			case 10: items[0].price = 10n ** 30n + 1n; break;
			case 11: items.at(-1).id = 0xffffffff; break;
			case 12: items[0].quantity = 10n ** 12n + 1n; break;
			case 13: items.reverse(); break;
			case 14: items.forEach(item => { item.eligible = true; item.price = 1000n; item.quantity = 1n; }); break;
		}
		yield order;
	}
}

// Keep integers exact in JSON. Compare *before* encoding so that returning
// a string in place of a bigint never silently counts as agreement.
const encode = value => JSON.parse(JSON.stringify(value, (_, v) => typeof v === "bigint" ? String(v) : v));
const compare = (reference, candidate, input) => {
	const expected = reference(structuredClone(input));
	const actual = candidate(structuredClone(input));
	if(isDeepStrictEqual(actual, expected)) return null;
	return { input, expected, actual };
};

/**
 * Propose strictly smaller inputs, never reassigning an ID.
 *
 * @param order Current failing order.
 */
function* reductions(order)
{
	const { items } = order;
	if(order.discount > 1n) yield { ...order, discount: 1n };
	for(const [i, item] of items.entries())
	{
		yield { ...order, items: items.toSpliced(i, 1) };
		for(const field of ["quantity", "price"])
			if(item[field] > 1n) yield { ...order, items: items.with(i, { ...item, [field]: 1n }) };
	}
}

/**
 * Find the first disagreement and shrink it without changing success/error classes.
 *
 * @param reference Installed Lean allocation function.
 * @param options Seed, case count, and optional fault injection.
 */
export function search(reference, options = {})
{
	const { seed = defaultSeed, count = 512, inject = false } = options;
	const candidate = inject ? order => allocate(order, floor) : allocate;
	let index = 0;
	for(const order of orders(seed, count))
	{
		let failure = compare(reference, candidate, order);
		if(failure)
		{
			outer: while(true)
			{
				for(const input of reductions(failure.input))
				{
					const next = compare(reference, candidate, input);
					if(next && next.expected.error === failure.expected.error && next.actual.error === failure.actual.error)
					{
						failure = next;
						continue outer;
					}
				}
				break;
			}
			return encode({ schema: 1, seed, index, inject, original: order, ...failure });
		}
		index++;
	}
	return null;
}

/**
 * Recompute the exact recorded case without running the generator or shrinker.
 *
 * @param reference Installed Lean allocation function.
 * @param record Parsed mismatch JSON.
 */
export function replay(reference, record)
{
	const { schema, input, inject, expected, actual } = record;
	if(schema !== 1 || typeof inject !== "boolean") throw new Error("Unknown replay format");
	const order = {
		...input, discount: BigInt(input.discount)
		, items: input.items.map(i => ({ ...i, price: BigInt(i.price), quantity: BigInt(i.quantity) }))
	};
	const failure = compare(reference, inject ? o => allocate(o, floor) : allocate, order);
	if(!failure || !isDeepStrictEqual(encode(failure), { input, expected, actual }))
		throw new Error("Recorded disagreement did not reproduce");
	return order;
}
