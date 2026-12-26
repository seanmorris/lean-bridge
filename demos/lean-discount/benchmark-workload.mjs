/** @file Compare full line allocations, including the generated package boundary. */
import { paired } from "../shared/package-bench.mjs";
import { allocateDiscount } from "./runtime.mjs";

/** Use rounded cumulative shares rather than remaining balances as a reference. */
export function createBenchmark()
{
	const items = Array.from({ length: 24 }, (_, id) => ({
		id, price: BigInt(199 + 77 * id)
		, quantity: BigInt(id % 3 + 1), eligible: id % 4 !== 0
	}));
	const order = { currency: "USD", items, discount: 1000n };
	const js = () => {
		const total = items.reduce((sum, i) => sum + (i.eligible ? i.price * i.quantity : 0n), 0n);
		let consumed = 0n, assigned = 0n;
		return items.map(({ id, price, quantity, eligible }) => {
			const gross = price * quantity;
			if(eligible) consumed += gross;
			const next = (consumed * order.discount + total - 1n) / total;
			const discount = next - assigned;
			assigned = next;
			return { id, quantity, discount, paid: gross - discount };
		});
	};
	const comparable = lines => lines.map(l => [l.id, String(l.quantity), String(l.discount), String(l.paid)]);
	return paired(() => comparable(allocateDiscount(order).ok.lines), () => comparable(js()));
}
