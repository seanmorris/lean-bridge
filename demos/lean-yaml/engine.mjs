/**
 * @file One call at a time in a worker, with a deadline. A call that fails or runs past the deadline
 * ends with its worker, and the next call starts another. A stack overflow leaves the Wasm runtime
 * unusable ("Component runtime is poisoned"), so a failed worker is never called again.
 */

/**
 * Start the worker and wait until the package has loaded.
 *
 * @param url Worker module.
 * @param deadline Longest a call may run, in milliseconds.
 */
export async function createEngine(url, deadline)
{
	let worker = null;
	let sequence = 0;
	let active = null;
	let queued = null;

	/** Create a worker and resolve with the limits its package reports. */
	const load = () => new Promise((resolve, reject) => {
		worker = new Worker(url, { type: "module" });
		worker.onmessage = ({ data }) => {
			if(data.type === "ready") resolve(data.limits);
			else if(data.type === "failed" && !active) reject(new Error(data.message));
			else settle(data);
		};
		worker.onerror = event => {
			reject(new Error(event.message || "The package did not load"));
			settle({ type: "failed", id: active?.id, message: event.message || "The worker stopped" });
		};
		worker.postMessage({ type: "load" });
	});

	/** End the current worker. The next call starts another. */
	function stop()
	{
		worker?.terminate();
		worker = null;
	}

	/**
	 * Finish the active call and start the newest waiting one.
	 *
	 * @param data Worker message, or a record made here for a call that ran out of time.
	 */
	function settle(data)
	{
		if(!active || data.id !== active.id) return;
		clearTimeout(active.timer);
		const { resolve } = active;
		active = null;
		if(data.type !== "result") stop();
		resolve(data);
		if(queued)
		{
			const next = queued;
			queued = null;
			begin(next);
		}
	}

	/**
	 * Send one document to the worker, loading a new worker first when the last one was ended.
	 *
	 * @param call Input text and the promise callbacks of its caller.
	 */
	async function begin(call)
	{
		const id = ++sequence;
		active = { id, resolve: call.resolve, timer: 0 };
		try
		{
			if(!worker) await load();
		}
		catch(error)
		{
			settle({ type: "failed", id, message: String(error.message) });
			return;
		}
		if(active?.id !== id) return;
		active.timer = setTimeout(() => settle({ type: "stopped", id }), deadline);
		worker.postMessage({ type: "run", id, input: call.input });
	}

	/**
	 * Run all three functions on one document. A newer call replaces one that is still waiting.
	 *
	 * @param input Document text.
	 */
	const run = input => new Promise(resolve => {
		const call = { input, resolve };
		if(!active)
		{
			begin(call);
			return;
		}
		queued?.resolve({ type: "replaced" });
		queued = call;
	});

	const limits = await load();
	return { limits, run, stop };
}
