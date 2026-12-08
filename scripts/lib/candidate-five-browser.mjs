/** @file Exercise a built site in the three installed engines with off-origin requests blocked. */
/**
 * Run the same installed browser clients independently in each production engine.
 *
 * @param root - Already-built site after removing the consumer's source and npm installation.
 * @param pw - Playwright installed by the candidate.
 * @param startSiteServer - Candidate loopback static server.
 * @param check - Suite-specific assertions for page, mounted React and worker observations.
 */
export async function runFiveBrowserEngines(root,pw,startSiteServer,check)
{
	const site=await startSiteServer({root,base: "/"}),engines={};
	try
	{
		for(const name of ["chromium","firefox","webkit"])
		{
			const browser=await pw[name].launch({headless: true});
			try
			{
				const context=await browser.newContext({serviceWorkers: "block"}),origin=new URL(site.url).origin;
				await context.route("**/*",r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
				const page=await context.newPage();await page.goto(site.url,{timeout: 90000});
				await page.waitForFunction(()=>Boolean(globalThis.recordReady),null,{timeout: 30000});
				let timer;const obs=await Promise.race([page.evaluate(async()=>(await globalThis.recordReady.promise)()),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(name+" installed browser execution timed out")),120000);})]).finally(()=>clearTimeout(timer));
				check(obs);engines[name]={version: browser.version(),observations: obs};
			}
			finally
			{await browser.close();}
		}
	}
	finally
	{await site.close();}
	return engines;
}
