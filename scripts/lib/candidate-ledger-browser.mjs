/** @file Run the packaged Ledger page, mounted React component and dedicated worker on fresh heaps. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {common,ledgerUI} from "./candidate-ledger-contract.mjs";

/**
 * A new context gives the plain client and React separate counters, initially zero.
 *
 * @param siteRoot - Source-free production deployment.
 * @param pw - Candidate Playwright runtime.
 * @param startSiteServer - Candidate's local static server.
 * @param wasm - Sorted digests of the component and shared runtime.
 */
export async function ledgerBrowsers(siteRoot,pw,startSiteServer,wasm)
{
	const site=await startSiteServer({root: siteRoot,base: "/"}),origin=new URL(site.url).origin,engines={};
	try
	{
		for(const engine of ["chromium","firefox","webkit"])
		{
			const browser=await pw[engine].launch({headless: true});
			try
			{
				const results={};
				for(const target of ["page","ui"])
				{
					const ctx=await browser.newContext({serviceWorkers: "block"});
					try
					{
						const denied=[],delivered=new Set();
						await ctx.route("**/*",async r=>{
							const url=new URL(r.request().url());
							if(url.origin!==origin)
							{denied.push(url.href);return r.abort();}
							if(!url.pathname.endsWith(".wasm")) return r.continue();
							const response=await r.fetch(),body=await response.body();
							assert.equal(response.status(),200);delivered.add(sha256(body));
							await r.fulfill({response,body});
						});
						const page=await ctx.newPage();await page.goto(site.url+"?"+target,{timeout: 90000});
						await page.waitForFunction(()=>Boolean(globalThis.ledgerDone || globalThis.ledgerFailed),null,{timeout: 90000});
						const observed=await page.evaluate(()=>({result: globalThis.ledgerDone,error: globalThis.ledgerFailed}));
						assert.ok(!observed.error,engine+" "+target+": "+observed.error);
						assert.deepEqual(observed.result,target==="page"?common:ledgerUI);
						assert.deepEqual([...delivered].sort(),wasm);assert.deepEqual(denied,[]);
						results[target]={observed: observed.result,assets: wasm};
					}
					finally
					{await ctx.close();}
				}
				engines[engine]={version: browser.version(),...results};
				console.log(engine+": verified Ledger in a page, mounted React and dedicated worker");
			}
			finally
			{await browser.close();}
		}
	}
	finally
	{await site.close();}
	return engines;
}
