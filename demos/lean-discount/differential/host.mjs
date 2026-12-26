/** @file Independent host implementation for orders with the v1 wire types. */

/**
 * Calculate the cumulative share through each item, not the remaining balance.
 * The test harness can substitute a faulty rounding function.
 *
 * @param order Typed order containing bigint amounts and quantities.
 * @param round Cumulative division rule.
 */
export function allocate(order, round = ceiling)
{
	const { items, discount, currency } = order;
	const invalid = { error: "order.invalid" };
	if(!/^[A-Z]{3}$/u.test(currency) || !items.length || items.length > 1024) return invalid;
	let total = 0n, prior = -1;
	const lines = [];
	for(const { id, quantity, price, eligible } of items)
	{
		if(id <= prior || quantity === 0n || quantity > 10n ** 12n || price > 10n ** 30n) return invalid;
		prior = id;
		const paid = price * quantity;
		if(eligible) total += paid;
		lines.push({ id, quantity, discount: 0n, paid });
	}
	if(discount > total) return { error: "discount.exceeds_eligible_total" };
	let prefix = 0n, assigned = 0n;
	for(let i = 0; assigned < discount; i++)
	{
		if(!items[i].eligible) continue;
		const line = lines[i];
		prefix += line.paid;
		const next = round(prefix * discount, total);
		line.discount = next - assigned;
		line.paid -= line.discount;
		assigned = next;
	}
	return { ok: { currency, lines } };
}

const ceiling = (a, b) => (a + b - 1n) / b;
