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
		const result = typeof data.input === "string"
			? { normalize: api.normalize(data.input), canonical: api.canonical(data.input), parse: api.parse(data.input) }
			: await preview(data.input);
		self.postMessage({ type: "result", id: data.id, result, milliseconds: performance.now() - started });
	}
	catch(error)
	{
		// An unexpected trap leaves the runtime unusable, so the page replaces this worker.
		self.postMessage({ type: "failed", id: data.id, message: String(error?.message ?? error) });
	}
};

/**
 * Pass a live replacement into Lean. Only selected snapshots cross the worker boundary.
 *
 * @param request Preview request from the workbench.
 * @param request.source Original stream text.
 * @param request.replacement A single replacement document.
 */
async function preview({ source, replacement })
{
	const { views } = await import("../assets/constraints/lean-yaml/views/lean-yaml-views.mjs");
	const { inline } = await import("./view.mjs");
	const stream = views.parse(source);
	try
	{
		const original = stream.unwrap();
		if(!original.size) return { error: "Enter a document to preview an edit." };
		const input = views.parse(replacement);
		try
		{
			const values = input.unwrap();
			if(values.size !== 1) return { error: "Use one replacement document." };
			const result = original.withIndex(0, values.at(0));
			try
			{
				return { before: inline(original.at(0).snapshot()), after: inline(result.at(0).snapshot()) };
			}
			finally
			{ result.dispose(); }
		}
		finally
		{ input.dispose(); }
	}
	catch(error)
	{
		if(error instanceof TypeError) return { error: error.message };
		throw error;
	}
	finally
	{ stream.dispose(); }
}
