/**
 * Real React roots. Remount while a worker reply is held, then deliver
 * that stale response after the next effect has committed.
 *
 * @file
 */
import { createElement, useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { createViews as tickets } from "@vo/ticket-browser";
import { createViews as yaml } from "@vo/yaml-browser";
import { launch } from "./scenario.mjs";

const waitFor = async predicate => {
	const deadline = performance.now() + 30000;
	while(!predicate())
	{
		if(performance.now() > deadline) throw new Error("React render deadline");
		await new Promise(resolve => setTimeout(resolve, 10));
	}
};

const example = async(role, check, refuse) => {
	const target = globalThis.document.getElementById("app"), ui = createRoot(target);
	const effects = [], commits = [], errors = [];
	const ticket = role === "ticket";
	const Panel = ({ value, delay }) => {
		const [answer, setAnswer] = useState("pending");
		useEffect(() => {
			const controller = new AbortController();
			const { signal } = controller;
			const local = ticket ? tickets() : yaml();
			const direct = ticket ? local.make(BigInt(value), "t" + value) : local.parse("n: " + value);
			const child = ticket ? direct.primary() : direct.at(0).get("n");
			const endpoint = launch(role);
			const { api, recorded } = endpoint;
			const effect = { local, direct, child, api, endpoint, value };
			effects.push(effect);
			if(delay) recorded.intercept = message => { effect.reply = message; };
			const task = async() => {
				const root = ticket ? await api.make(BigInt(value), "t" + value, { signal })
					: await api.parse("n: " + value, { signal });
				try
				{
					const view = ticket ? await root.primary({ signal }) : await (await root.at(0, { signal })).get("n", { signal });
					const snapshot = await view.snapshot({ signal });
					const remote = ticket ? snapshot.label : String(snapshot.n);
					const current = ticket ? child.label() : String(child.snapshot().n);
					if(current !== remote) throw new Error("Local and worker values disagree");
					if(!signal.aborted)
					{
						commits.push(remote);
						setAnswer(remote);
					}
				}
				finally
				{
					if(!signal.aborted) await root.dispose();
				}
			};
			effect.result = task().catch(error => {
				if(signal.aborted && error.name === "AbortError") effect.cancelled = true;
				else errors.push(String(error));
			});
			return () => {
				controller.abort();
				direct.dispose();
				local.close();
				effect.closed = api.close();
			};
		}, [value, delay]);
		return createElement("output", null, answer);
	};
	const render = (value, delay = false) => flushSync(() => {
		ui.render(createElement(Panel, { key: value, value, delay }));
	});
	const expected = n => ticket ? "t" + n : String(n);
	try
	{
		render(2);
		await waitFor(() => target.textContent === expected(2) || errors.length);
		if(errors.length) throw new Error(errors.join());
		await effects[0].result;
		render(17, true);
		await waitFor(() => effects[1]?.reply || errors.length);
		if(errors.length) throw new Error(errors.join());
		render(73);
		await waitFor(() => target.textContent === expected(73) || errors.length);
		if(errors.length) throw new Error(errors.join());
		await Promise.all(effects.map(e => e.result));
		effects[1].endpoint.replay(effects[1].reply);
		effects[2].endpoint.replay(effects[1].reply);
		await new Promise(resolve => setTimeout(resolve, 20));
		check(role + " React ignores stale reply", target.textContent === expected(73));
		check(role + " React effect order", commits.join() === [expected(2), expected(73)].join());
	}
	finally
	{ flushSync(() => ui.unmount()); }
	const closed = await Promise.all(effects.map(e => e.closed));
	check(role + " React cleanup", target.textContent === "" && effects.length === 3
		&& effects.every(e => e.local.stats().leases === 0 && e.local.stats().owners === 0)
		&& closed[0] && !closed[1] && closed[2]);
	check(role + " React cancellation", effects[1].cancelled && errors.length === 0);
	for(const effect of effects)
	{
		await refuse(role + " React stale local " + effect.value, effect.child.snapshot, "ReferenceError");
		await refuse(role + " React stale worker " + effect.value, effect.api.stats, "ReferenceError");
	}
	return { commits, cleaned: effects.length, cancelled: effects[1].value };
};

/**
 * Verify both generated clients independently, including effect cleanup.
 *
 * @param check - Assertion collector.
 * @param refuse - Rejection collector.
 */
export async function mountClients(check, refuse)
{
	const ticket = await example("ticket", check, refuse);
	const document = await example("yaml", check, refuse);
	return { ticket, document };
}
