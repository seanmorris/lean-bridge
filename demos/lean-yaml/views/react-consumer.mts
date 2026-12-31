/** @file React consumer reading selected data on a dedicated YAML worker. */
import { createElement, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { connectYamlViews } from "./async.mjs";

const { Worker, document } = globalThis;
const start = (timeoutMs = 30000) => connectYamlViews(
	new Worker(new URL("./worker.mjs", import.meta.url), { type: "module" }), { timeoutMs }
);

/**
 * Show a single selected field. Replacing the input retires the previous
 * worker and prevents late replies from overwriting the current result.
 *
 * @param props - Source of the mapping to display.
 * @param props.source - One YAML document.
 */
function Counter({ source }: Record<"source", string>)
{
	const [answer, setAnswer] = useState<Record<"source" | "text", string>>();
	useEffect(() => {
		const api = start(), abort = new AbortController();
		const options = { signal: abort.signal };
		const read = async () => {
			const stream = await api.parse(source, options);
			try
			{
				const doc = await stream.at(0, options);
				const count = await doc?.get("count", options);
				const copy = await count?.snapshot(options);
				if(copy?.kind !== "int") throw new TypeError("Missing integer");
				if(!abort.signal.aborted) setAnswer({ source, text: String(copy.n) });
			}
			finally
			{
				if(!abort.signal.aborted) await stream.dispose();
			}
		};
		void read().catch(error => {
			if(!abort.signal.aborted) setAnswer({ source, text: String(error) });
		});
		return () => {
			abort.abort();
			void api.close().catch(error => console.error(error));
		};
	}, [source]);
	return createElement("output", null, answer?.source === source ? answer.text : "Loading");
}

const timed = start(1);
try
{
	await timed.parse("count: 1");
	throw new Error("Expected timeout during worker startup");
}
catch(error)
{
	if(!(error instanceof DOMException) || error.name !== "TimeoutError") throw error;
}
finally
{
	await timed.close();
}
const first = start();
const stale = await first.parse("count: 2");
await first.close();
try
{
	await stale.snapshot();
	throw new Error("Closed worker returned a snapshot");
}
catch(error)
{
	if(!(error instanceof ReferenceError)) throw error;
}
const root = createRoot(document.body.appendChild(document.createElement("main")));
root.render(createElement(Counter, { source: "count: 9007199254740993" }));
