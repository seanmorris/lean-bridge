/** @file Instrument each fresh workbench document without shipping test code. */

/**
 * Install native counters before any controller prepares handles, including on Back.
 *
 * @param page Playwright page.
 * @param install Self-contained browser function.
 * @param options Serializable runtime URL and export names.
 */
export const beforeMount = (page, install, options) => page.route("**/assets/hydrate-*.js", async route => {
	const response = await route.fetch();
	const prefix = `await (${install})(${JSON.stringify(options)});\n`;
	await route.fulfill({ response, body: prefix + await response.text() });
});

/**
 * Observe after the application's pagehide cleanup, before the JS realm disappears.
 * Clear the previous sample first so a missing event cannot pass the next check.
 *
 * @param page Playwright page.
 */
export const observeExit = page => page.evaluate(() => {
	globalThis.sessionStorage.removeItem("audit:exit");
	globalThis.addEventListener("pagehide", () => {
		const snapshot = {
			handles: globalThis.__graphHandles?.() ?? globalThis.__portHandles?.()
			, lifecycle: globalThis.__graphLifecycle?.()
			, union: globalThis.unionBenchmarkAudit
			, proof: globalThis.proofLifecycle?.()
		};
		globalThis.sessionStorage.setItem("audit:exit", JSON.stringify(snapshot));
	}, { once: true });
});

/**
 * Read the preceding document's final counters.
 *
 * @param page Playwright page.
 */
export const exitSnapshot = page => page.evaluate(() => {
	const saved = globalThis.sessionStorage.getItem("audit:exit");
	if(!saved) throw new Error("Missing workbench departure snapshot");
	return JSON.parse(saved);
});
