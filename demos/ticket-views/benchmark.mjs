/** @file Compare complete read cycles on the same installed Bundle. */
import assert from "node:assert/strict";
import api from "@owned/borrows";
import { measurePairedBenchmark } from "../shared/node-benchmark.mjs";
import { ticketViews } from "./api.mjs";

const views = ticketViews(api);
const ticket = api.newTicket(42n, "counter");
const bundle = api.copyValue({
	primary: ticket.get(), spare: { tag: "none" }, peers: [], history: []
	, payload: { count: 0n, bytes: new Uint8Array() }
}, { resultOf: "echoRecord" });
const fresh = () => {
	let sum = 0n;
	for(let i = 0; i < 8; i++)
	{
		const lease = api.primary(bundle);
		try
		{ sum += api.serial(lease.get()); }
		finally
		{ lease.dispose(); }
	}
	return sum;
};
const scoped = () => {
	const scope = views.open(bundle);
	try
	{
		const child = scope.primary();
		let sum = 0n;
		for(let i = 0; i < 8; i++) sum += child.serial();
		return sum;
	}
	finally
	{ scope.dispose(); }
};
try
{
	const { left, right } = await measurePairedBenchmark(fresh, scoped, {
		check: (a, b) => {
			assert.equal(a, 336n);
			assert.equal(b, a);
		}
	});
	console.log(JSON.stringify({ reads: 8, fresh: left, scoped: right, speedup: left.medianMs / right.medianMs }));
}
finally
{
	bundle.dispose();
	ticket.dispose();
	api.close();
}
