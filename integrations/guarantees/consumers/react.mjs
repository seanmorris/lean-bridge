/** @file Run real React effects with deliberately out-of-order completions. */
import { createElement, useEffect, useState, version } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";

/**
 * Render a checked call and keep its result alive until cleanup.
 *
 * @param name Installed package.
 * @param api Ordinary exports.
 * @param checked Checked exports.
 */
export async function exercise(name, api, checked)
{
	const owned = name.startsWith("@owned/");
	const { document } = globalThis;
	const element = document.body.appendChild(document.createElement("div"));
	const owners = [], commits = [];
	let cleanups = 0, canceled = 0;
	const call = (input, ticket) => {
		if(name === "intervals")
			return checked.width(checked.width.create({ lo: 1n, hi: input }));
		if(name === "callbacksubtypes")
			return checked.callHost(checked.callHost.create(api.withRecovery(() => input, input)));
		if(input === 0n)
		{
			if(name === "@owned/borrow") return checked.mixedTicket.create(ticket, ticket);
			return checked.bundle.create(ticket, { tag: "none" }, [ticket], [], { count: 1n, bytes: new Uint8Array() });
		}
		return checked.serial(checked.serial.create(ticket));
	};
	const Result = ({ job }) => {
		const [message, setMessage] = useState("pending");
		useEffect(() => {
			let active = true;
			const owner = owned ? api.newTicket(job.input, "React") : null;
			if(owner) owners.push(owner);
			job.finished = job.ready.then(() => {
				if(!active)
				{ canceled++; return; }
				let text;
				try
				{ text = String(call(job.input, owner)); }
				catch(error)
				{ text = String(error.code ?? error.status ?? error.name); }
				commits.push(text);
				flushSync(() => setMessage(text));
			});
			return () => {
				active = false;
				owner?.dispose();
				cleanups++;
			};
		}, [job]);
		return createElement("output", null, message);
	};
	let root = createRoot(element);
	const render = input => {
		let release;
		const ready = new Promise(resolve => { release = resolve; });
		const job = { input, ready };
		flushSync(() => root.render(createElement(Result, { job })));
		if(!job.finished) throw Error("Effect did not start");
		return async expected => {
			release();
			await job.finished;
			if(element.textContent !== expected) throw Error("Expected " + expected + ", saw " + element.textContent);
		};
	};
	const rejection = {
		intervals: "interval.reversed"
		, callbacksubtypes: "validation.callback.recovery"
		, "@owned/borrow": "1", "@owned/transfer": "TypeError"
	}[name];
	const first = name === "intervals" ? "2" : "3";
	const last = name === "intervals" ? "7" : "8";
	await render(3n)(first);
	const stale = render(4n);
	await render(0n)(rejection);
	await stale(rejection);
	await render(8n)(last);
	const late = render(0n);
	root.unmount();
	await late("");
	root = createRoot(element);
	await render(3n)(first);
	root.unmount();
	if(commits.join() !== [first, rejection, last, first].join() || canceled !== 2 || cleanups !== 6)
		throw Error("React committed stale state or skipped cleanup");
	if(owned && (owners.length !== 6 || !owners.every(value => value.disposed) || !api.close()))
		throw Error("React left an owner alive");
	element.remove();
	return { react: version, rejection, cleanups, canceled, released: owners.length };
}
