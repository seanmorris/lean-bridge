/** @file Check exact browser diagnostic policy independently of installed application acceptance. */
import assert from "node:assert/strict";
import {EventEmitter} from "node:events";
import test from "node:test";
import {observeInstalledBrowserDiagnostics} from "./helpers/installed-browser-diagnostics.mjs";
const message=(type,text,url)=>({type: ()=>type,text: ()=>text,location: ()=>({url})});
const missing="Failed to load resource: the server responded with a status of 404 (Not Found)";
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
