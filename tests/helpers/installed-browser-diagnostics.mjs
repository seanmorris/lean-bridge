/** @file Keep browser diagnostics through shutdown; validate deliberate loader failures separately from ordinary execution. */
import assert from "node:assert/strict";

const network404="Failed to load resource: the server responded with a status of 404 (Not Found)";
const streaming={
	chromium: "Failed to execute 'compile' on 'WebAssembly': HTTP status code is not ok"
	, firefox: "WebAssembly: Response has unsupported MIME type '' expected 'application/wasm'"
	, webkit: "Unexpected response MIME type. Expected 'application/wasm'"
};
// Workers additionally do a synchronous XHR. The first four bytes of our 404 body are "Miss".
const invalidBody={
	chromium: "WebAssembly.instantiate(): expected magic word 00 61 73 6d, found 4d 69 73 73 @+0"
	, firefox: "wasm validation error: at offset 4: failed to match magic number"
	, webkit: "WebAssembly.Module doesn't parse at byte 0: module doesn't start with '\\0asm'"
};
const checkLoaderFailure=(events,requests,{engine,worker,wasm,loader,lines,dom})=>{
	assert.ok(Object.hasOwn(streaming,engine));
	assert.deepEqual(requests,Array(worker?3:2).fill(wasm));
	const reason=worker?"CompileError: "+invalidBody[engine]:"both async and sync fetching of the wasm failed";
	const abort="Aborted("+reason+")";
	assert.equal(dom,abort+". Build with -sASSERTIONS for more info.");
	const expected=[
		"wasm streaming compile failed: TypeError: "+streaming[engine]
		, "falling back to ArrayBuffer instantiation"
		, "failed to asynchronously prepare wasm: "+reason
		, abort
	];
	// Playwright does not forward resource errors in every engine/realm.
	const messages=events.filter(d=>!(d.kind==="error"&&d.url===wasm&&d.text===network404));
	assert.ok(events.length-messages.length<=requests.length);
	assert.deepEqual(messages,expected.map((text,i)=>({kind: "error",text,url: loader,line: lines[i]})));
};

/**
 * Observe all pages and dedicated-worker console messages in one isolated application context.
 *
 * @param context - The actual Playwright browser context, before its first application page is opened.
 */
export function observeInstalledBrowserDiagnostics(context)
{
	const diagnostics=[],missingWasm=[];
	context.on("console",message=>{
		if(["warning","error"].includes(message.type()))diagnostics.push({kind: message.type(),text: message.text(),url: message.location().url,line: message.location().lineNumber});
	});
	context.on("weberror",event=>diagnostics.push({kind: "weberror",text: event.error().message,url: event.page()?.url()??""}));
	const expectMissingWasm=url=>{assert.ok(new URL(url).pathname.endsWith(".wasm"));missingWasm.push(url);};
	const assertClean=()=>{
		const unexpected=diagnostics.filter(d=>!(d.kind==="error"&&missingWasm.includes(d.url)&&d.text===network404));
		assert.deepEqual(unexpected,[],"installed browser emitted unexpected console or execution diagnostics");
	};
	// End only a validated failure phase; recovery has no diagnostic exemption.
	const finishInjectedFailure=control=>{
		if(control)checkLoaderFailure(diagnostics.splice(0),missingWasm.splice(0),control);
		else
		{assertClean();diagnostics.length=0;missingWasm.length=0;}
	};
	return {expectMissingWasm,assertClean,finishInjectedFailure};
}
