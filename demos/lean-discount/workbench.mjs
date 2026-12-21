/** @file A cart and a local record of its returns. All monetary decisions run in Lean. */
import { allocateDiscount, calculateRefund, validateAllocation } from "./runtime.mjs";

const products = ["Notebook", "Ink pen", "Pencil case"];
const money = cents => "$" + cents / 100n + "." + String(cents % 100n).padStart(2, "0");
const sum = values => values.reduce((a, b) => a + b, 0n);

/**
 * Show one receipt at a time. Cart edits always start a new transaction.
 *
 * @param root Workbench element.
 * @param busy Suspend timing while editing the coupon.
 */
export function mount(root, busy)
{
	root.innerHTML = `<div class="coupon-lab">
 <div class="toolbar">
  <button data-mixed aria-pressed="true">Mixed cart</button>
  <button data-equal aria-pressed="false">Three equal prices</button>
  <button data-reset>Reset order</button>
 </div>
 <div class="coupon-columns">
  <section class="surface">
   <h2>At checkout</h2>
   <label>Coupon <strong data-coupon></strong>
    <input type="range" min="0" max="2500" value="1000" step="1" data-slider aria-label="Coupon in cents">
   </label>
   <div class="coupon-grid"><span>Eligible</span><span>Price</span><span>Discount</span><span>Paid</span></div>
   <div data-cart></div>
   <div class="coupon-grid coupon-total" data-total></div>
   <p class="hint" data-note></p>
   <button data-tamper>Check a receipt with 1¢ added</button>
   <p role="status" data-check-result></p>
  </section>
  <section class="surface">
   <h2>At the returns desk</h2>
   <p>Return one unit at a time. Retry the last request to see what happens if it arrives twice.</p>
   <div data-actions></div>
   <div class="coupon-credit"><span>Refunded so far</span><strong class="stat" data-credit></strong></div>
   <button data-retry disabled>Retry last request</button>
   <ol data-log aria-live="polite"></ol>
  </section>
 </div>
 <p class="hint">Changing the cart or coupon starts a new order. This example keeps return counts in the page. It does not issue payments.</p>
</div>`;
	const $ = selector => root.querySelector(selector);
	let equal = false;
	let order, allocation, last;
	const counts = new Map();
	let credited = 0n;
	const slider = $("[data-slider]");
	/** Update controls in place so keyboard focus stays on the last return. */
	function refresh()
	{
		$("[data-credit]").textContent = money(credited);
		$("[data-retry]").disabled = !last;
		for(const { id, quantity } of order.items)
		{
			const count = counts.get(id) ?? 0n;
			const button = $("[data-return='" + id + "']");
			button.disabled = !allocation || count === quantity;
			button.nextElementSibling.textContent = count + " of " + quantity + " returned";
		}
	}
	/**
	 * Submit a cumulative quantity against the saved count, never the displayed amount.
	 *
	 * @param id Stable item ID.
	 * @param target Total units the customer has returned on this line.
	 */
	function refund(id, target)
	{
		const result = calculateRefund(order, allocation, { id, previous: counts.get(id) ?? 0n, target });
		if("error" in result) throw Error(result.error);
		const repeat = counts.get(id) === target;
		counts.set(id, result.ok.returned);
		credited += result.ok.amount;
		last = { id, target };
		const entry = document.createElement("li");
		entry.textContent = (repeat ? "Retry: " : "") + products[id] + " · " + money(result.ok.amount)
			+ (repeat ? " (already refunded)" : " refunded");
		const log = $("[data-log]");
		log.prepend(entry);
		if(log.children.length > 5) log.lastElementChild.remove();
		refresh();
	}
	/** Reprice the order and replace the local return history. */
	function price()
	{
		credited = 0n;
		counts.clear();
		last = null;
		$("[data-log]").replaceChildren();
		$("[data-check-result]").textContent = "";
		order.discount = BigInt(slider.value);
		$("[data-coupon]").textContent = money(order.discount);
		slider.setAttribute("aria-valuetext", money(order.discount));
		allocation = allocateDiscount(order).ok;
		for(const { id } of order.items)
		{
			const line = allocation?.lines[id];
			$("[data-share='" + id + "']").textContent = line ? money(line.discount) : "—";
			$("[data-paid='" + id + "']").textContent = line ? money(line.paid) : "—";
		}
		const gross = sum(order.items.map(i => i.price * i.quantity));
		const total = $("[data-total]");
		total.innerHTML = allocation
			? "<strong>Total</strong><span>" + money(gross) + "</span><span>" + money(order.discount)
				+ "</span><span>" + money(sum(allocation.lines.map(l => l.paid))) + "</span>"
			: "";
		$("[data-note]").textContent = !allocation
			? "The coupon exceeds the eligible total. Lower it or include another item."
			: equal && order.discount === 1000n && order.items.every(i => i.eligible)
				? "Three shares of $3.33 leave 1¢. The notebook has the lowest item ID, so it gets $3.34."
				: "Each line gets its share of the coupon. Only checked items count toward the split.";
		$("[data-tamper]").disabled = !allocation;
		refresh();
	}
	/** Switch carts without carrying a return count into the next order. */
	function reset()
	{
		$("[data-equal]").setAttribute("aria-pressed", String(equal));
		$("[data-mixed]").setAttribute("aria-pressed", String(!equal));
		slider.value = "1000";
		const items = products.map((_, id) => ({
			id, price: equal ? 1000n : [1299n, 875n, 499n][id]
			, quantity: !equal && id === 0 ? 2n : 1n, eligible: equal || id !== 2
		}));
		order = { currency: "USD", discount: 1000n, items };
		const cart = $("[data-cart]"), actions = $("[data-actions]");
		cart.replaceChildren();
		actions.replaceChildren();
		for(const item of items)
		{
			const { id, quantity, price: unit } = item;
			const line = document.createElement("div");
			line.className = "coupon-grid";
			line.innerHTML = `<label><input type="checkbox"> ${products[id]}<small>${quantity} × ${money(unit)}</small></label>
				<span>${money(unit * quantity)}</span><span data-share="${id}"></span><span data-paid="${id}"></span>`;
			const box = line.querySelector("input");
			box.checked = item.eligible;
			box.onchange = () => { item.eligible = box.checked; price(); };
			cart.append(line);
			const action = document.createElement("div");
			action.className = "row";
			action.innerHTML = `<button data-return="${id}">Return ${products[id].toLowerCase()}</button><span></span>`;
			action.firstElementChild.onclick = () => refund(id, (counts.get(id) ?? 0n) + 1n);
			actions.append(action);
		}
		price();
	}
	$("[data-reset]").onclick = reset;
	$("[data-equal]").onclick = () => { equal = true; reset(); };
	$("[data-mixed]").onclick = () => { equal = false; reset(); };
	$("[data-retry]").onclick = () => refund(last.id, last.target);
	$("[data-tamper]").onclick = () => {
		const altered = structuredClone(allocation);
		altered.lines[0].paid++;
		$("[data-check-result]").textContent = validateAllocation(order, altered)
			? "Accepted" : "Rejected. The notebook’s paid amount is 1¢ too high. The original receipt is unchanged.";
	};
	slider.oninput = price;
	slider.onpointerdown = () => busy(true);
	slider.onchange = slider.onpointercancel = slider.onpointerup = slider.onblur = () => busy(false);
	reset();
	busy(false);
	return () => busy(false);
}
