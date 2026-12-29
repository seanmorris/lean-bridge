/** @file Keep browser diagnostics through shutdown; validate deliberate loader failures separately from ordinary execution. */
import assert from "node:assert/strict";
import {nominalSubtypeEntryBrowserWarnings} from "./nominal-subtype-entry.mjs";

// The original, String.toList/Float.pow, and Lean 4.37.1 lazy runtimes use legacy Wasm EH.
const legacyEhRuntimes=new Set([
	"a55c9bce8ff5d0bccbb5eddf3a14142fb01661d05d2a46ba7279bc3772539a95"
	, "4d35d3099e6a1381848c7b5416a46b8b643613c6e18f8343a506661df8fc22dc"
	, "4e1d73bc8838747a13b6fa056807f0b0b3d0b47e11d9d8cc1fc00434fedbad0c"
]);
const threadedRuntime="5dcb7e6909778e075c6ccda5dec7c26ed43e11d76c8baa06199bd4ed090625c8";
const instantiateThread="\t\tif (ENVIRONMENT_IS_PTHREAD) return receiveInstance(new WebAssembly.Instance(wasmModule, getWasmImports()), wasmModule);";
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
const checkLoaderFailure=(events,requests,{engine,worker,wasm,loader,lines,dom,preflight})=>{
	assert.ok(Object.hasOwn(streaming,engine));
	if(preflight)
	{
		assert.deepEqual(requests,[wasm]);
		assert.equal(dom,"side-module bytes are not the selected component");
		// Some engines also report the injected 404 as a resource error.
		assert.ok(events.length<=1);
		for(const event of events)
			assert.deepEqual([event.kind,event.url,event.text],["error",wasm,network404]);
		return;
	}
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
	const firefox=context.browser?.()?.browserType().name()==="firefox";
	context.on("console",message=>{
		const kind=message.type();
		if(!["warning","error"].includes(kind))return;
		const {url,lineNumber: line,columnNumber: column}=message.location();
		diagnostics.push({kind,text: message.text(),url,line,...kind==="warning"?{column}:{}});
	});
	context.on("weberror",event=>diagnostics.push({kind: "weberror",text: event.error().message,url: event.page()?.url()??""}));
	const expectMissingWasm=url=>{assert.ok(new URL(url).pathname.endsWith(".wasm"));missingWasm.push(url);};
	const assertClean=(assets=[])=>{
		// Firefox emits this location-free compiler diagnostic, unlike an application's console.warn.
		// Require a captured response with the exact legacy runtime bytes, not just a .wasm URL.
		const threaded=firefox&&assets.some(a=>a.status===200&&a.sha256===threadedRuntime);
		const loaded=threaded||firefox&&assets.some(a=>a.status===200&&legacyEhRuntimes.has(a.sha256));
		const [warning]=nominalSubtypeEntryBrowserWarnings.firefox;
		const unexpected=diagnostics.filter(d=>{
			if(d.kind==="error"&&missingWasm.includes(d.url)&&d.text===network404)return false;
			if(!loaded||d.kind!=="warning")return true;
			if(d.url===""&&d.line===0&&d.column===1&&d.text===warning)return false;
			// Firefox also points at the generated pthread instantiation site. Bundle names vary by build.
			if(!threaded||d.line!==286||d.column!==54)return true;
			if(!assets.some(a=>a.status===200&&a.url===d.url&&a.taskLine===instantiateThread))return true;
			return d.text!==warning.slice(0,-1)+' {file: "'+d.url+'" line: 286}]';
		});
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
