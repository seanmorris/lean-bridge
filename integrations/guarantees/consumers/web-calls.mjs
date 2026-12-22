/** @file Browser and worker assertions. No server-side dependencies. */
/**
 * Fail the current browser case if an expected behavior is missing.
 *
 * @param ok Test outcome.
 * @param reason What the client expected.
 */
const check = (ok, reason) => {
	if(!ok) throw new Error(reason);
};

/**
 * Run a successful operation, reject bad input, and check recovery.
 *
 * @param name Public package coordinate.
 * @param api Installed ordinary exports.
 * @param checked Installed checked exports.
 * @param form Local or cloned endpoints.
 */
export function exercise(name, api, checked, form = { lo: 3n, hi: 10n })
{
	if(name === "intervals")
	{
		const input = checked.width.create(form);
		check(checked.width(input) === 7n, "Unexpected width");
		form.hi = 1n;
		const bad = checked.widths.tryCreate([[], [form]]);
		check(!bad.ok && bad.error.code === "interval.reversed"
			&& JSON.stringify(bad.error.path) === '[1,0,"hi"]', "Missing endpoint");
		try
		{ checked.width(structuredClone(input)); throw new Error("Clone accepted"); }
		catch(error)
		{ if(!(error instanceof TypeError)) throw error; }
		check(api.width({ lo: 0n, hi: 0n }) === 0n && checked.width(input) === 7n, "Copy changed");
		return bad.error.code;
	}
	if(name === "callbacksubtypes")
	{
		const host = checked.callHost;
		const valid = host.create(api.withRecovery(value => value, 1n));
		check(host(valid) === 1n, "Initial callback failed");
		const bad = host.tryCreate(api.withRecovery(() => 1n, 0n));
		check(!bad.ok && bad.error.code === "validation.callback.recovery", "Accepted invalid fallback");
		check(host(valid) === 1n, "Callback did not recover");
		return bad.error.code;
	}
	const ticket = api.newTicket(7n, "browser");
	check(api.serial(ticket) === 7n, "Ticket missing");
	let rejection;
	if(name === "@owned/borrow")
	{
		const borrowed = checked.retainTicket(checked.retainTicket.create(ticket));
		const view = borrowed.get();
		const bad = checked.mixedTicket.tryCreate(ticket, ticket);
		check(!bad.ok && bad.error.status === 1, "Accepted duplicate owner");
		rejection = bad.error.status;
		check(checked.serial(checked.serial.create(view)) === 7n, "Borrow failed");
		ticket.dispose();
		check(!checked.serial.tryCreate(view).ok, "Borrow survived disposal");
	}
	else
	{
		check(name === "@owned/transfer", "Unknown package");
		const spare = { tag: "none" }, payload = { count: 1n, bytes: Uint8Array.of(7) };
		const bad = checked.bundle.tryCreate(ticket, spare, [ticket], [], payload);
		check(!bad.ok && bad.error instanceof TypeError && !ticket.disposed, "Failed transfer consumed input");
		rejection = bad.error.name;
		const record = { primary: ticket, spare, peers: [ticket], history: [], payload };
		const moved = checked.echoRecord(checked.echoRecord.create(record));
		check(ticket.disposed && api.serial(moved.primary) === 7n, "Invalid handoff");
		moved.primary.dispose();
	}
	check(api.close(), "Component did not close");
	return rejection;
}
