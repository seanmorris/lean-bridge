/** @file Start workbench downloads in parallel without competing for first paint. */

/** Cancel pending hints when the controller is ready to fetch its own binaries. */
export function preloadAfterPaint()
{
	const binaries = globalThis.document.querySelector('#workbench-wasm');
	let paintObserver;
	if(binaries && globalThis.PerformanceObserver?.supportedEntryTypes?.includes('paint'))
	{
		paintObserver = new globalThis.PerformanceObserver(entries => {
			if(!entries.getEntriesByName('first-contentful-paint').length) return;
			paintObserver.disconnect();
			globalThis.document.head.append(binaries.content);
		});
		paintObserver.observe({ type: 'paint', buffered: true });
	}
	return () => paintObserver?.disconnect();
}
