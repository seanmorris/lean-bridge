/** @file Exercise a built site in the three installed engines with off-origin requests blocked. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {observeInstalledBrowserDiagnostics} from "../../tests/helpers/installed-browser-diagnostics.mjs";

const checkContext=async (browser,site,isolated,executionMs,name,check)=>{
	const context=await browser.newContext({serviceWorkers: "block"}),origin=new URL(site.url).origin;
	const diagnostics=observeInstalledBrowserDiagnostics(context),pending=[],foreign=[];
	try
	{
		await context.route("**/*",route=>{
			const url=route.request().url();
			if(new URL(url).origin===origin)return route.continue();
			foreign.push(url);return route.abort();
		});
		context.on("response",response=>{
			const url=response.url(),{pathname}=new URL(url);
			const task=isolated&&name==="firefox"&&/^\/assets\/task-[\w-]+\.js$/u.test(pathname);
			if(!task&&!pathname.endsWith(".wasm"))return;
			pending.push(response.body().then(bytes=>({
				url,status: response.status(),sha256: sha256(bytes)
				,...task?{taskLine: bytes.toString().split("\n",286)[285]}:{}
			})).catch(error=>({error})));
		});
		const page=await context.newPage();await page.goto(site.url,{timeout: 90000});
		if(isolated && !await page.evaluate(()=>globalThis.crossOriginIsolated && typeof globalThis.SharedArrayBuffer==="function"))throw new Error(name+" installed site cannot use the threaded runtime");
		await page.waitForFunction(()=>Boolean(globalThis.recordReady),null,{timeout: 30000});
		let timer;
		const observations=await Promise.race([
			page.evaluate(async()=>(await globalThis.recordReady.promise)())
			, new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(name+" installed browser execution timed out")),executionMs);})
		]).finally(()=>clearTimeout(timer));
		check(observations);
		await Promise.all(pending);
		return {version: browser.version(),observations};
	}
	finally
	{
		await context.close();
		const assets=await Promise.all(pending);
		for(const a of assets)
		{assert.ifError(a.error);assert.equal(a.status,200);}
		assert.deepEqual(foreign,[]);
		diagnostics.assertClean(assets);
	}
};

/**
 * Run the same installed browser clients independently in each production engine.
 *
 * @param root - Already-built site after removing the consumer's source and npm installation.
 * @param pw - Playwright installed by the candidate.
 * @param startSiteServer - Candidate loopback static server.
 * @param check - Suite-specific assertions for page, mounted React and worker observations.
 * @param isolated - Require a cross-origin-isolated deployment for the shared-memory runtime.
 * @param executionMs - Time allowed per engine to complete the original application calls.
 */
export async function runFiveBrowserEngines(root,pw,startSiteServer,check,isolated=false,executionMs=120000)
{
	const site=await startSiteServer({root,base: "/",isolated}),engines={};
	try
	{
		for(const name of ["chromium","firefox","webkit"])
		{
			const browser=await pw[name].launch({headless: true});
			try
			{engines[name]=await checkContext(browser,site,isolated,executionMs,name,check);}
			finally
			{await browser.close();}
		}
	}
	finally
	{await site.close();}
	return engines;
}
