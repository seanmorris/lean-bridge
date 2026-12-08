/** @file Deploy the consumer alone and observe the bytes and outcomes in three browser engines. */
import assert from "node:assert/strict";
import {readFile,readdir,rename,rm,writeFile} from "node:fs/promises";
import {createRequire} from "node:module";
import {join,sep} from "node:path";
import {pathToFileURL} from "node:url";
import {sha256} from "../../src/capsule/node.mjs";
import {faultRequests,faultOutcomes,reactFaults,workerFaults} from "./candidate-ledger-fault-contract.mjs";

const entries=["ledger-fault-page.mjs","ledger-fault-worker.mjs"];
const html='<div id="trap"></div><script type="module" src="./ledger-fault-page.mjs"></script>';
const once=async(browser,url,wasm,target,request)=>{
	const ctx=await browser.newContext({serviceWorkers: "block"});
	try
	{
		const blocked=[],seen=new Set(),origin=new URL(url).origin;
		await ctx.route("**/*",async r=>{
			const u=new URL(r.request().url());
			if(u.origin!==origin)
{blocked.push(u.href);return r.abort();}
			if(!u.pathname.endsWith(".wasm")) return r.continue();
			const response=await r.fetch(),body=await response.body();assert.equal(response.status(),200);
			seen.add(sha256(body));await r.fulfill({response,body});
		});
		const p=await ctx.newPage();await p.goto(url,{timeout: 90000});
		await p.waitForFunction(()=>typeof globalThis.runFault==="function",null,{timeout: 90000});
		const observed=await p.evaluate(async arg=>globalThis.runFault(arg),{target,request});
		assert.deepEqual([...seen].sort(),wasm);assert.deepEqual(blocked,[]);return observed;
	}
	finally
	{await ctx.close();}
};
/**
 * Exercise page, mounted React and dedicated worker in throwaway browser contexts.
 *
 * @param options - Installed consumer and exact expected deployed Wasm bytes.
 * @param options.cwd - Candidate checkout supplying the toolchain.
 * @param options.work - Private route workspace.
 * @param options.moved - Relocated consumer installation.
 * @param options.wasm - Sorted original hashes including the diagnostic.
 */
export async function deployLedgerFaults({cwd,work,moved,wasm})
{
	const req=createRequire(join(cwd,"package.json")),deps=join(moved,"node_modules")+sep,seen=new Set();
	for(const h of wasm) assert.match(h,/^[a-f0-9]{64}$/u);assert.equal(new Set(wasm).size,4);
	const entry={"index.html": sha256(html)};await writeFile(join(moved,"index.html"),html);
	for(const name of entries)
	{
		const b=await readFile(new URL("../../tests/fixtures/candidate-npm-consumers/"+name,import.meta.url));
		entry[name]=sha256(b);await writeFile(join(moved,name),b);
	}
	const inspect=id=>{
		if(!id.startsWith("\0") && id.includes(sep+"node_modules"+sep))
		{assert.ok(id.startsWith(deps),id);seen.add(id.slice(deps.length));}
		return null;
	};
	const audit=()=>({name: "installed-ledger-fault-only",load: inspect});
	const {build}=await import(pathToFileURL(req.resolve("vite")).href);
	await build({root: moved,configFile: false,publicDir: false,envDir: false,logLevel: "error",plugins: [audit()],worker: {format: "es",plugins: ()=>[audit()]},build: {target: "esnext",assetsInlineLimit: 0}});
	for(const name of ["@example/ledger-io","owned-aggregates","@lean-bridge/runtime","react","react-dom"])
		assert.ok([...seen].some(p=>p.startsWith(name+"/")),name);
	const dist=join(work,"site");await rename(join(moved,"dist"),dist);await rm(moved,{recursive: true});
	const assets=join(dist,"assets"),binaries=[];
	for(const n of await readdir(assets)) if(n.endsWith(".wasm")) binaries.push(sha256(await readFile(join(assets,n))));
	assert.deepEqual([...new Set(binaries)].sort(),wasm);
	const {startSiteServer}=await import(pathToFileURL(join(cwd,"site/serve.mjs")).href),pw=req("playwright");
	const site=await startSiteServer({root: dist,base: "/"}),browsers={};
	try
	{
		for(const engine of ["chromium","firefox","webkit"])
		{
			const browser=await pw[engine].launch({headless: true});
			try
			{
				const b={version: browser.version()};
				for(const [target,expected] of [["page",faultOutcomes],["react",reactFaults]])
				{
					b[target]=[];
					for(const request of faultRequests) b[target].push(await once(browser,site.url,wasm,target,request));
					assert.deepEqual(b[target],expected);
				}
				b.worker=await once(browser,site.url,wasm,"worker",faultRequests);assert.deepEqual(b.worker,workerFaults);
				browsers[engine]=b;console.log(engine+": observed declared recovery and terminal retirement in page, React and worker");
			}
			finally
			{await browser.close();}
		}
	}
	finally
	{await site.close();}
	return {entry,wasm,browsers};
}
