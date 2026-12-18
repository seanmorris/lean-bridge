/** @file Exercise the installed-browser diagnostic guard with real window, worker, exception and injected-network controls; no Lean compilation. */
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {observeInstalledBrowserDiagnostics} from "../tests/helpers/installed-browser-diagnostics.mjs";
import {launchInstalledChromium} from "../tests/helpers/javascript-wasm-installed-browser.mjs";
const [destination,...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length);
const sources={
	clean: 'globalThis.ready=42;'
	, warning: 'console.warn("late window warning");globalThis.ready=42;'
	, error: 'console.error("late window error");globalThis.ready=42;'
	, exception: 'globalThis.ready=42;setTimeout(()=>{throw new Error("uncaught application error")},0);'
	, worker: 'const w=new Worker("/worker.mjs",{type:"module"});w.onmessage=()=>{globalThis.ready=42;w.terminate()};'
	, missing: 'fetch("/failure.wasm").then(()=>{globalThis.ready=42});'
};
const worker='console.warn("dedicated worker warning");postMessage(42);',root=await mkdtemp(join(tmpdir(),"lb-browser-diagnostic-controls-"));
const server=createServer((request,response)=>{
	const path=new URL(request.url,"http://local").pathname;
	if(path==="/failure.wasm")
	{response.writeHead(404);response.end("Explicitly missing control WASM");return;}
	if(path==="/worker.mjs")
	{response.writeHead(200,{"Content-Type": "text/javascript"});response.end(worker);return;}
	const name=path.slice(1);assert.ok(Object.hasOwn(sources,name));response.writeHead(200,{"Content-Type": "text/html"});response.end('<!doctype html><link rel="icon" href="data:,"><script type="module">'+sources[name]+"</script>");
});
let session;
try
{
	await new Promise(ready=>server.listen(0,"127.0.0.1",ready));const origin="http://127.0.0.1:"+server.address().port;
	session=await launchInstalledChromium(root,process.env.CHROMIUM_PATH);const results=[];
	for(const name of Object.keys(sources))for(const injected of name==="missing"?[false,true]:[false])
	{
		const context=await session.browser.newContext(),diagnostics=observeInstalledBrowserDiagnostics(context),page=await context.newPage();
		if(injected)diagnostics.expectMissingWasm(origin+"/failure.wasm");
		const exception=name==="exception"?context.waitForEvent("weberror"):null;
		await page.goto(origin+"/"+name);await page.waitForFunction(()=>globalThis.ready===42);if(exception)await exception;
		await context.close();const expected=name==="clean"||injected;
		if(expected)diagnostics.assertClean();else assert.throws(()=>diagnostics.assertClean(),/unexpected console or execution diagnostics/u);
		results.push({control: name,injected,correctLookingOutput: 42,accepted: expected});
	}
	// Exercise direct launch callers, which share the default context across pages.
	const version=session.browser.version(),context=session.browser.contexts()[0];
	for(const name of ["worker","clean"])
	{
		const page=await context.newPage();
		await page.goto(origin+"/"+name);await page.waitForFunction(()=>globalThis.ready===42);
		await page.close();
	}
	const noisy=session;session=null;
	await assert.rejects(noisy.close(),error=>{
		assert.match(error.message,/unexpected console or execution diagnostics/u);
		assert.deepEqual(error.actual.map(d=>[d.kind,d.text]),[["warning","dedicated worker warning"]]);
		return true;
	});
	results.push({control: "default-context-worker-before-clean-page",injected: false,correctLookingOutput: 42,accepted: false});
	session=await launchInstalledChromium(root,process.env.CHROMIUM_PATH);
	const clean=await session.browser.contexts()[0].newPage();
	await clean.goto(origin+"/clean");await clean.waitForFunction(()=>globalThis.ready===42);await clean.close();
	await session.close();session=null;
	results.push({control: "default-context-clean",injected: false,correctLookingOutput: 42,accepted: true});
	const sourceHash=async file=>sha256(await readFile(new URL("../tests/helpers/"+file+".mjs",import.meta.url)));
	const bytes=canonicalJson({scope: "browser-diagnostic-guard-controls-not-installed-coverage",browser: version,sources: {...Object.fromEntries(Object.entries(sources).map(([k,v])=>[k,sha256(v)])),worker: sha256(worker)},guard: await sourceHash("installed-browser-diagnostics"),launcher: await sourceHash("javascript-wasm-installed-browser"),results});
	await writeFile(resolve(destination),bytes,{flag: "wx"});console.log("Nine real Chromium diagnostic controls passed "+sha256(bytes));
}
finally
{await session?.close();server.closeAllConnections();await new Promise(done=>server.close(done));await rm(root,{recursive: true});}
