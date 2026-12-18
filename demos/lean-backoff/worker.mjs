/** @file One run per worker; termination cancels computation and releases Wasm. */
import { simulate } from "./scenario.mjs";

// Register before the package's asynchronous Wasm initialization. A message
// delivered while a static dependency awaits its runtime would be lost.
self.onmessage = async ({ data }) => {
	try
	{
		const api = await import("./runtime.mjs");
		self.postMessage(simulate(api, data));
	}
	catch(error)
	{
		self.postMessage({ error: String(error) });
	}
};
