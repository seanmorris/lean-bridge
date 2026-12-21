/** @file Common storefront and offline npm installation checks. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/**
 * Run the portable order and return cases through the supplied generated API.
 *
 * @param api Generated package exports.
 */
export function verifyVectors(api)
{
	const vectors = JSON.parse(readFileSync(new URL("vectors.json", import.meta.url)));
	for(const v of vectors)
	{
		const items = v.items.map(([id, price, quantity, eligible]) =>
			({ id, price: BigInt(price), quantity: BigInt(quantity), eligible }));
		const order = { currency: v.currency, discount: BigInt(v.discount), items };
		const outcome = api.allocateDiscount(order);
		if(v.error)
		{
			assert.deepEqual(outcome, { error: v.error }, v.name);
			continue;
		}
		const lines = items.map(({ id, quantity }, i) => ({
			id, quantity, discount: BigInt(v.lines[i][0]), paid: BigInt(v.lines[i][1])
		}));
		const allocation = { currency: v.currency, lines };
		assert.deepEqual(outcome, { ok: allocation }, v.name);
		assert(api.validateAllocation(order, allocation));
		const altered = structuredClone(allocation);
		altered.lines[0].paid++;
		assert(!api.validateAllocation(order, altered));
		assert.deepEqual(api.prepare(order, altered), { error: "allocation.mismatch" });
		const checkout = api.prepare(order, allocation).ok;
		const counts = new Map();
		try
		{
			for(const [id, count, amount, cumulative] of v.returns)
			{
				const previous = counts.get(id) ?? 0n;
				const target = BigInt(count);
				const request = { id, previous, target };
				const returned = previous > target ? previous : target;
				const expected = cumulative === undefined ? { error: amount }
					: { ok: { returned, amount: BigInt(amount), cumulative: BigInt(cumulative) } };
				assert.deepEqual(api.calculateRefund(order, allocation, request), expected, v.name);
				assert.deepEqual(api.refundPrepared(checkout, request), expected, v.name);
				assert.deepEqual(api.calculateRefund(order, altered, request), { error: "allocation.mismatch" });
				if(expected.ok) counts.set(id, returned);
			}
		} finally
		{
			checkout.dispose();
		}
	}
	return vectors.length;
}
