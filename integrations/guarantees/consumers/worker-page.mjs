/** @file Check what a page can send to an installed worker package. */

/**
 * Send ordinary values and try to smuggle in a live page handle.
 *
 * @param name Installed package name.
 * @param api Page-side ordinary entry.
 * @param checked Page-side checked entry.
 */
export async function exercise(name, api, checked)
{
	const ticket = name.startsWith("@owned/") ? api.newTicket(9n, "page") : null;
	const request = ticket ? checked.serial.create(ticket)
		: name === "intervals" ? checked.width.create({ lo: 2n, hi: 9n })
			: checked.callHost.create(api.withRecovery(value => value, 1n));
	const run = async () => {
		const worker = new globalThis.Worker("/entry.js", { type: "module" });
		let timeout;
		try
		{
			return await new Promise((resolve, reject) => {
				timeout = setTimeout(() => reject(Error("Missing worker response")), 30000);
				worker.onerror = event => reject(Error(event.message));
				worker.onmessageerror = () => reject(Error("Invalid worker response"));
				worker.onmessage = event => {
					if(!event.data.ready) return resolve(event.data);
					try
					{ send(); }
					catch(error)
					{ reject(error); }
				};
				const send = () => {
					const data = { request, ticket, input: { lo: 3n, hi: 10n } };
					try
					{ worker.postMessage(data); }
					catch(error)
					{
						if(!ticket || error.name !== "DataCloneError") throw error;
						worker.postMessage({ ...data, ticket: null, refused: true });
					}
					data.input.hi = 1n;
				};
			});
		}
		finally
		{
			clearTimeout(timeout);
			worker.terminate();
		}
	};
	let first;
	try
	{
		first = await run();
		const next = await run();
		if(!first.rejection || JSON.stringify(first) !== JSON.stringify(next))
			throw Error("Unexpected worker results: " + JSON.stringify([first, next]));
		if(ticket && checked.serial(request) !== 9n) throw Error("Worker consumed page ticket");
	}
	finally
	{ ticket?.dispose(); }
	if(ticket && !api.close()) throw Error("Page component still in use");
	return { ...first, workers: 2 };
}
