/** @file Run the actual threaded SDK and the same compiled DSOs in both browser owner realms. */
import assert from "node:assert/strict";
import {copyFile,mkdir,readFile,writeFile} from "node:fs/promises";
import {dirname,join,resolve} from "node:path";
import {launchInstalledChromium} from "./javascript-wasm-installed-browser.mjs";
import {collectModuleClosure} from "./module-closure.mjs";
import {startSiteServer} from "../../site/serve.mjs";
import {sha256} from "../../src/capsule/node.mjs";

/**
 * The final member case intentionally poisons the owner and crashes one requesting pthread.
 *
 * @param events - All warnings and errors through context shutdown.
 * @param url - Origin and prefix of this isolated probe.
 * @param hashes - Digests of successful task.wasm responses in this context.
 */
export const checkMemberTrap=(events,url,hashes)=>{
	assert.ok(hashes.length>0);
	for(const hash of hashes)assert.equal(hash,"85e4a698a88a64f0f6cc7b336aa6e421cbef7235cdd568146468c8b6dcbc96b3");
	assert.deepEqual(events,[{
		kind: "RuntimeError",message: "unreachable",page: url
		, location: {url: url+"task.wasm",line: 0,column: 0x236f79}
	}]);
};

const memberProbe=async (browser,url,worker,evaluate)=>{
	const context=await browser.newContext({serviceWorkers: "block"}),events=[];
	const pending=[];
	context.on("response",response=>{
		if(response.url()===url+"task.wasm"&&response.status()===200)
			pending.push(response.body().then(sha256).catch(error=>events.push({kind: "response",message: error.message})));
	});
	context.on("console",m=>{
		if(["warning","error"].includes(m.type()))events.push({kind: m.type(),message: m.text()});
	});
	context.on("weberror",e=>events.push({kind: e.error().name,message: e.error().message,page: e.page()?.url(),location: e.location()}));
	let count,timer;
	try
	{
		await context.route("**/*",route=>route.request().url().startsWith(url)?route.continue():route.abort());
		const page=await context.newPage();
		await page.goto(url);
		const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error("Member probe timed out")),90000);});
		count=await Promise.race([page.evaluate(evaluate,worker),deadline]);
		await Promise.all(pending);
	} finally
	{clearTimeout(timer);await context.close();}
	checkMemberTrap(events,url,await Promise.all(pending));
	return count;
};

/**
 * Serve only the test assets and their real module dependencies under COOP/COEP.
 *
 * @param cwd - Private directory holding the compiled components.
 * @param kit - Verified pthread SDK directory.
 * @param checks - Number of assertions completed by the Node owner.
 */
export const checkThreadedHostBrowsers=async (cwd,kit,checks)=>{
	const pkg=join(cwd,"node_modules/probe");
	const files=await collectModuleClosure("tests/fixtures/javascript-threaded-host/member-cases.mjs");
	for(const file of files)
	{
		assert.match(file,/^(?:tests\/fixtures\/javascript-threaded-host|src\/(?:abi|runtime|release))\/[\w.-]+\.mjs$/u);
		await mkdir(dirname(join(pkg,file)),{recursive: true});await copyFile(resolve(file),join(pkg,file));
	}
	for(const name of ["task.mjs","task.wasm"]) await copyFile(join(kit,name),join(pkg,name));
	for(const name of ["C.wasm","D.wasm"]) await copyFile(join(cwd,name),join(pkg,name));
	const model=JSON.parse(await readFile(join(cwd,"model.json")));
	await writeFile(join(pkg,"start.mjs"),`import create from "./task.mjs";
import {exerciseThreadedMembers} from "./tests/fixtures/javascript-threaded-host/member-cases.mjs";
const bytes=async name=>new Uint8Array(await (await fetch(new URL(name,import.meta.url))).arrayBuffer());
export const check=async()=>exerciseThreadedMembers({create,main:await bytes("task.wasm"),
  components:await Promise.all(["C.wasm","D.wasm"].map(bytes)),model:${JSON.stringify(model)}});
`);
	await writeFile(join(pkg,"module-worker.mjs"),`import {check} from "./start.mjs";
try {postMessage({checks:await check()});} catch(error){postMessage({error:String(error.stack??error)});}`);
	const evaluate=async useWorker=>{
		if(!useWorker)return (await import("/installed/probe/start.mjs")).check();
		const worker=new globalThis.Worker("/installed/probe/module-worker.mjs",{type: "module"});
		try
		{
			const workerChecks=await new Promise((ok,fail)=>{
				worker.onmessage=({data})=>data.error?fail(new Error(data.error)):ok(data.checks);
				worker.onerror=e=>fail(new Error(e.message));
			});
			return workerChecks;
		} finally
		{worker.terminate();}
	};
	await writeFile(join(pkg,"index.html"),"<!doctype html>");
	const site=await startSiteServer({root: pkg,base: "/installed/probe/",isolated: true});
	try
	{
		const session=await launchInstalledChromium(cwd);
		try
		{
			const probe=worker=>memberProbe(session.browser,site.url,worker,evaluate);
			const result={page: await probe(false),worker: await probe(true)};
			assert.deepEqual(result,{page: checks,worker: checks});
			return result;
		} finally
		{await session.close();}
	} finally
	{await site.close();}
};
