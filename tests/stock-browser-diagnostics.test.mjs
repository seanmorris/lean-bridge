/** @file Check exact browser diagnostic policy independently of installed application acceptance. */
import assert from "node:assert/strict";
import {EventEmitter} from "node:events";
import test from "node:test";
import {observeInstalledBrowserDiagnostics} from "./helpers/installed-browser-diagnostics.mjs";
import {runCopiedPhpWasmPage} from "./helpers/copied-fixture-php-wasm.mjs";
import {checkMemberTrap} from "./helpers/javascript-threaded-host-browsers.mjs";
import {nominalSubtypeEntryBrowserWarnings} from "./helpers/nominal-subtype-entry.mjs";
import {runFiveBrowserEngines} from "../scripts/lib/candidate-five-browser.mjs";

test("only the injected owner fault may trap once in a verified threaded probe",()=>{
	const url="http://127.0.0.1:1234/installed/probe/";
	const hash="85e4a698a88a64f0f6cc7b336aa6e421cbef7235cdd568146468c8b6dcbc96b3";
	const location={url: url+"task.wasm",line: 0,column: 0x236f79};
	const trap={kind: "RuntimeError",message: "unreachable",page: url,location};
	checkMemberTrap([trap],url,[hash]);
	for(const hashes of [[],[""],[hash,"0".repeat(64)]])
		assert.throws(()=>checkMemberTrap([trap],url,hashes));
	for(const events of [
		[],[trap,trap],[trap,{kind: "warning",message: "late"}]
		, [{...trap,page: url+"other"}],[{...trap,kind: "Error"}]
		, [{...trap,message: "different"}]
		, [{...trap,location: {...location,column: location.column+1}}]
		, [{...trap,location: {...location,url: url+"other.wasm"}}]
	])assert.throws(()=>checkMemberTrap(events,url,[hash]));
});
const message=(type,text,url,lineNumber)=>({type: ()=>type,text: ()=>text,location: ()=>({url,lineNumber})});
test("copied PHP-Wasm closes its context before accepting the public result",async()=>{
	const result={checks: 42},url="http://localhost:4040/copied/";
	const run=async onClose=>{
		const events=[],context=new EventEmitter();
		context.route=async()=>{};
		context.newPage=async()=>({
			goto: async target=>assert.equal(target,url+"?loading=lazy&mode=strict")
			, waitForFunction: async()=>{}
			, evaluate: async()=>{events.push("result");return {result};}
		});
		context.close=async()=>{events.push("close");onClose(context);};
		try
		{return await runCopiedPhpWasmPage({newContext: async()=>context},url,"lazy","strict");}
		finally
		{assert.deepEqual(events,["result","close"]);}
	};
	assert.deepEqual(await run(()=>{}),result);
	for(const event of [
		c=>c.emit("console",message("warning","shutdown warning",url))
		, c=>c.emit("console",message("error","worker failure",url+"worker.mjs"))
		, c=>c.emit("weberror",{error: ()=>new Error("late exception"),page: ()=>null})
	])await assert.rejects(run(event),/unexpected console or execution diagnostics/u);
});
const missing="Failed to load resource: the server responded with a status of 404 (Not Found)";
test("the five-host runner waits for context shutdown and refuses late diagnostics or foreign requests",async()=>{
	const run=async event=>{
		const closed=[];
		const engine={launch: async()=>({
			version: ()=>"1.0",close: async()=>{closed.push("browser");}
			, newContext: async()=>{
				const context=new EventEmitter();
				context.route=async (_,route)=>{context.intercept=route;};
				context.newPage=async()=>({
					goto: async()=>{},waitForFunction: async()=>{},evaluate: async()=>42
				});
				context.close=async()=>{closed.push("context");await event(context);};
				return context;
			}
		})};
		const serve=async()=>({url: "http://local/",close: async()=>{closed.push("server");}});
		const pw={chromium: engine,firefox: engine,webkit: engine};
		try
		{return await runFiveBrowserEngines(".",pw,serve,n=>assert.equal(n,42));}
		finally
		{assert.deepEqual(closed.slice(-3),["context","browser","server"]);}
	};
	assert.deepEqual(Object.keys(await run(()=>{})),["chromium","firefox","webkit"]);
	await assert.rejects(run(c=>c.emit("console",message("warning","late","http://local/app.js"))),/unexpected console/u);
	await assert.rejects(run(c=>c.intercept({request: ()=>({url: ()=>"https://foreign.invalid/"}),abort: async()=>{}})),/foreign.invalid/u);
	await assert.rejects(run(c=>c.emit("response",{
		url: ()=>"http://local/module.wasm",status: ()=>200
		, body: async()=>{throw new Error("incomplete body");}
	})),/incomplete body/u);
});
test("Firefox's legacy WASM compiler warning requires the actual runtime response and engine location",()=>{
	const [text]=nominalSubtypeEntryBrowserWarnings.firefox;
	const asset={status: 200,sha256: "a55c9bce8ff5d0bccbb5eddf3a14142fb01661d05d2a46ba7279bc3772539a95"};
	const check=({engine="firefox",assets=[asset],url="",lineNumber=0,columnNumber=1,kind="warning",content=text}={})=>{
		const context=new EventEmitter();
		context.browser=()=>({browserType: ()=>({name: ()=>engine})});
		const guard=observeInstalledBrowserDiagnostics(context);
		context.emit("console",{type: ()=>kind,text: ()=>content,location: ()=>({url,lineNumber,columnNumber})});
		guard.assertClean(assets);
	};
	check();
	const patched={status: 200,sha256: "4d35d3099e6a1381848c7b5416a46b8b643613c6e18f8343a506661df8fc22dc"};
	check({assets: [patched]});
	for(const change of [
		{engine: "webkit"},{engine: "chromium"},{assets: []}
		, {assets: [{...patched,status: 404}]}
		, {assets: [{...patched,sha256: patched.sha256.slice(0,-1)+"0"}]}
		, {assets: [patched],url: "http://local/app.js"}
		, {assets: [{...asset,status: 404}]}
		, {assets: [{...asset,sha256: "0".repeat(64)}]}
		, {url: "http://local/app.js"},{lineNumber: 1},{columnNumber: 2}
		, {kind: "error"},{content: text+" "}
	])assert.throws(()=>check(change),/unexpected console or execution diagnostics/u);
});
test("Firefox's pthread warning requires both the threaded runtime and its exact served instantiation site",()=>{
	const [warning]=nominalSubtypeEntryBrowserWarnings.firefox;
	const runtime={status: 200,sha256: "85e4a698a88a64f0f6cc7b336aa6e421cbef7235cdd568146468c8b6dcbc96b3"};
	const url="http://127.0.0.1:4111/assets/task-Dnis0NNP.js";
	const task={url,status: 200,taskLine: "\t\tif (ENVIRONMENT_IS_PTHREAD) return receiveInstance(new WebAssembly.Instance(wasmModule, getWasmImports()), wasmModule);"};
	const text=warning.slice(0,-1)+' {file: "'+url+'" line: 286}]';
	const check=({engine="firefox",assets=[runtime,task],lineNumber=286,columnNumber=54,content=text,kind="warning"}={})=>{
		const context=new EventEmitter();
		context.browser=()=>({browserType: ()=>({name: ()=>engine})});
		const guard=observeInstalledBrowserDiagnostics(context);
		context.emit("console",{type: ()=>kind,text: ()=>content,location: ()=>({url,lineNumber,columnNumber})});
		guard.assertClean(assets);
	};
	check();
	for(const change of [
		{engine: "chromium"},{assets: [runtime]},{assets: [task]}
		, {kind: "error"},{lineNumber: 285},{columnNumber: 55}
		, {assets: [runtime,{...task,status: 404}]}
		, {assets: [runtime,{...task,url: url+"x"}]}
		, {assets: [runtime,{...task,taskLine: "console.warn(text)"}]}
		, {content: text+" "},{content: warning}
	])assert.throws(()=>check(change),/unexpected console or execution diagnostics/u);
});
test("browser console warnings/errors and execution errors cannot hide behind correct observations",()=>{
	for(const event of [
		c=>c.emit("console",message("warning","shutdown warning","http://local/app.mjs"))
		, c=>c.emit("console",message("error","worker failed","http://local/worker.mjs"))
		, c=>c.emit("weberror",{error: ()=>new Error("uncaught worker error"),page: ()=>null})
	]) {
		const context=new EventEmitter(),guard=observeInstalledBrowserDiagnostics(context);guard.assertClean();event(context);assert.throws(()=>guard.assertClean(),/unexpected console or execution diagnostics/u);
	}
});
test("only the precise registered injected WASM 404 is allowed, never unrelated errors or warnings",()=>{
	const url="http://local/failure.wasm";
	for(const [type,text,location]of [["error",missing,url],["error",missing,"http://local/other.wasm"],["error","application failed",url],["warning",missing,url]])
	{
		const context=new EventEmitter(),guard=observeInstalledBrowserDiagnostics(context);guard.expectMissingWasm(url);context.emit("console",message(type,text,location));
		if(type==="error"&&text===missing&&location===url)guard.assertClean();else assert.throws(()=>guard.assertClean());
	}
	const context=new EventEmitter(),guard=observeInstalledBrowserDiagnostics(context);context.emit("console",message("error",missing,url));assert.throws(()=>guard.assertClean());assert.throws(()=>guard.expectMissingWasm("http://local/application.mjs"));
});
test("recovery clears the injected-failure exemption and messages remain observed through shutdown",()=>{
	const context=new EventEmitter(),guard=observeInstalledBrowserDiagnostics(context),url="http://local/failure.wasm";guard.expectMissingWasm(url);context.emit("console",message("error",missing,url));guard.finishInjectedFailure();guard.assertClean();context.emit("console",message("error",missing,url));assert.throws(()=>guard.assertClean());
});
test("component preflight requires one authenticated asset failure and clean recovery",()=>{
	const wasm="http://local/component.wasm",other="http://local/main.wasm";
	const dom="side-module bytes are not the selected component";
	const network=message("error",missing,wasm);
	const replay=(events,requests=[wasm],change={})=>{
		const context=new EventEmitter(),guard=observeInstalledBrowserDiagnostics(context);
		for(const url of requests)guard.expectMissingWasm(url);
		for(const event of events)context.emit("console",event);
		guard.finishInjectedFailure({engine: "chromium",preflight: true,wasm,dom,...change});
		guard.assertClean();
		context.emit("console",network);
		assert.throws(()=>guard.assertClean());
	};
	replay([]);
	replay([network]);
	for(const requests of [[],[other],[wasm,wasm]])assert.throws(()=>replay([],requests));
	for(const change of [{dom: "unrelated"},{engine: "unknown"},{preflight: false}])
		assert.throws(()=>replay([],undefined,change));
	for(const events of [
		[network,network],[message("error",missing,other)]
		, [message("warning",missing,wasm)],[message("error","unexpected",wasm)]
	])assert.throws(()=>replay(events));
});
test("missing runtime requires the exact loader sites, retries, abort and engine; recovery stays strict",()=>{
	const wasm="http://local/main.wasm",loader="http://local/component.js";
	const reason="both async and sync fetching of the wasm failed";
	const control={
		wasm,loader,engine: "chromium",worker: false,lines: [153,154,144,117]
		, dom: "Aborted("+reason+"). Build with -sASSERTIONS for more info."
	};
	const events=[
		message("error",missing,wasm)
		, message("error","wasm streaming compile failed: TypeError: Failed to execute 'compile' on 'WebAssembly': HTTP status code is not ok",loader,153)
		, message("error","falling back to ArrayBuffer instantiation",loader,154)
		, message("error",missing,wasm)
		, message("error","failed to asynchronously prepare wasm: "+reason,loader,144)
		, message("error","Aborted("+reason+")",loader,117)
	];
	const replay=(input,change={},requests=[wasm,wasm])=>{
		const context=new EventEmitter(),guard=observeInstalledBrowserDiagnostics(context);
		for(const url of requests)guard.expectMissingWasm(url);
		for(const event of input)context.emit("console",event);
		guard.finishInjectedFailure({...control,...change});
		guard.assertClean();
		context.emit("console",events[2]);
		assert.throws(()=>guard.assertClean());
	};
	replay(events);
	for(const change of [
		{engine: "webkit"},{worker: true},{loader: "http://local/other.js"}
		, {dom: "unexpected error"},{lines: [153,154,145,117]}
	])assert.throws(()=>replay(events,change));
	assert.throws(()=>replay(events,{},[wasm]));
	assert.throws(()=>replay(events,{},[wasm,"http://local/wrong.wasm"]));
	assert.throws(()=>replay(events.slice(0,-1)));
	assert.throws(()=>replay(events.toReversed()));
	for(const extra of [events[0],events[2],message("warning","late",loader,144),message("error","other",loader,117)])
		assert.throws(()=>replay([...events,extra]));
});
