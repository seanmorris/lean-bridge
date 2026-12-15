/** @file Keep browser diagnostics through context shutdown; exempt only the exact missing-WASM response injected by a failure control. */
import assert from "node:assert/strict";

/**
 * Observe all pages and dedicated-worker console messages in one isolated application context.
 *
 * @param context - The actual Playwright browser context, before its first application page is opened.
 */
export function observeInstalledBrowserDiagnostics(context)
{
	const diagnostics=[],missingWasm=new Set();
	context.on("console",message=>{
		if(["warning","error"].includes(message.type()))diagnostics.push({kind: message.type(),text: message.text(),url: message.location().url});
	});
	context.on("weberror",event=>diagnostics.push({kind: "weberror",text: event.error().message,url: event.page()?.url()??""}));
	const expectMissingWasm=url=>{assert.ok(new URL(url).pathname.endsWith(".wasm"));missingWasm.add(url);};
	const assertClean=()=>{
		const unexpected=diagnostics.filter(d=>!(d.kind==="error"&&missingWasm.has(d.url)&&d.text==="Failed to load resource: the server responded with a status of 404 (Not Found)"));
		assert.deepEqual(unexpected,[],"installed browser emitted unexpected console or execution diagnostics");
	};
	// End only a validated failure phase; recovery has no diagnostic exemption.
	const finishInjectedFailure=()=>{assertClean();diagnostics.length=0;missingWasm.clear();};
	return {expectMissingWasm,assertClean,finishInjectedFailure};
}
