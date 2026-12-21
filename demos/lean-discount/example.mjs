/** @file Split a $10 coupon and refund one item exactly once. */
import { allocateDiscount, validateAllocation, calculateRefund } from "@lean-gallery/discount";

const order = {
	currency: "USD"
	, discount: 1000n
	, items: [1, 2, 3].map(id => ({ id, price: 1000n, quantity: 1n, eligible: true }))
};
const allocation = allocateDiscount(order);
if("error" in allocation) throw Error(allocation.error);
console.log(allocation.ok.lines.map(line => line.discount)); // 334n, 333n, 333n
if(!validateAllocation(order, allocation.ok)) throw Error("Unexpected allocation");

let previous = 0n;
for(const target of [1n, 1n])
{
	const result = calculateRefund(order, allocation.ok, { id: 1, previous, target });
	if("error" in result) throw Error(result.error);
	previous = result.ok.returned;
	console.log(result.ok.amount); // 666n, then 0n on retry
}
