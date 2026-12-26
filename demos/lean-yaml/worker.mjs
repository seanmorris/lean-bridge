/** @file Runs the package off the page's thread. Ending the worker stops a call and releases its Wasm memory. */

/**
 * Answer one message from the page: load the package, or run its three functions on a document.
 * The handler is registered before the package's asynchronous Wasm initialization. A message
 * delivered while a static dependency awaits its runtime would be lost.
 *
 * @param root0 Message event.
 * @param root0.data Request from the page: its type and, for a run, its id and the document text.
 */
self.onmessage = async ({ data }) => {
	try
	{
		const api = await import("./runtime.mjs");
		if(data.type === "load")
		{
			self.postMessage({ type: "ready", limits: api.limits });
			return;
		}
		const started = performance.now();
		const result = { normalize: api.normalize(data.input), canonical: api.canonical(data.input), parse: api.parse(data.input) };
		self.postMessage({ type: "result", id: data.id, result, milliseconds: performance.now() - started });
	}
	catch(error)
	{
		// An unexpected trap leaves the runtime unusable, so the page replaces this worker.
		self.postMessage({ type: "failed", id: data.id, message: String(error?.message ?? error) });
	}
};
