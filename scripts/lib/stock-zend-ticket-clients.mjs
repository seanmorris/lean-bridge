/** @file Run the unchanged public resource-callback application from a genuine source-free npm/Composer installation before and after relocation. */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {mkdir,mkdtemp,readFile,realpath,rename,rm,statfs,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,sep} from "node:path";
import {promisify} from "node:util";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../../src/build/native-artifacts.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {startSiteServer} from "../../site/serve.mjs";
import {launchInstalledChromium} from "../../tests/helpers/javascript-wasm-installed-browser.mjs";
import {captureZendInstallerFiles} from "./stock-zend-install-metadata.mjs";
import {installVerifiedNpmByName} from "./candidate-zend-npm-install.mjs";
import {ticketPackages} from "./candidate-zend-ticket-npm.mjs";
import {installZendComposerByName} from "./candidate-zend-worker-deploy.mjs";
import {stockTicketContexts,stockTicketOutput,checkStockTicketRuns,checkStockTicketInstallation} from "./stock-zend-ticket-results.mjs";
const hash=v=>sha256(canonicalJson(v)),run=promisify(execFile),identity=b=>({bytes: b.length,sha256: sha256(b)});
/**
 * Hash every real installed file without accepting symlinks or producer references.
 *
 * @param root - Physical source-free application directory.
 */
async function inventory(root)
{
	const files={};for(const path of await nativeArtifactPaths(root))files[path]=identity(await readFile(join(root,path)));return files;
}

/**
 * Exercise a fresh browser realm using the original unchanged driver; reject page/console/network failures even when output looks successful.
 *
 * @param options - Live local-only browser, original program and frozen installed inventory.
 */
async function browserCall(options)
{
	const {browser,address,app,context,program,vendors,deployment,record,placement}=options,page=await browser.contexts()[0].newPage(),diagnostics=[],paths=new Set(),origin=new URL(address).origin;let timer;page.on("console",m=>{if(["error","warning"].includes(m.type()))diagnostics.push(m.type()+": "+m.text());});page.on("pageerror",e=>diagnostics.push("pageerror: "+e.message));page.on("requestfailed",r=>diagnostics.push("requestfailed: "+r.url()));page.on("response",r=>{if(r.status()!==200)diagnostics.push("HTTP "+r.status()+": "+r.url());else paths.add(decodeURIComponent(new URL(r.url()).pathname).slice(1)||"index.html");});await page.route("**/*",r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());try
	{
		await page.goto(address);const pending=page.evaluate(async({loading,mode,program,vendors})=>{
			const {PhpWeb}=await import("/node_modules/php-wasm/PhpWeb.mjs"),{runInstalled}=await import("/installed.mjs"),vendor=mode==="composer"?await Promise.all(vendors.map(async f=>{const r=await fetch("/vendor/"+f);if(!r.ok)throw new Error("Missing "+f);return [f,new Uint8Array(await r.arrayBuffer())];})):null;return runInstalled({Host: PhpWeb,loading,program,vendor});
		},{...context,program,vendors}),deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error("Installed Ticket browser caller timed out")),120000);}),observed=await Promise.race([pending,deadline]);const requests=[];for(const path of [...paths].sort())
		{
			const absolute=await realpath(join(app,path));assert.ok(absolute.startsWith(app+sep));const id=identity(await readFile(absolute));assert.deepEqual(id,deployment[path]);requests.push({path,...id});
		}await record({placement,...context,observed,requests,diagnostics});assert.equal(observed,JSON.stringify(stockTicketOutput));assert.deepEqual(diagnostics,[]);return {observed: JSON.parse(observed),browser: {...context,requests,diagnostics}};
	}catch(error)
	{await record({placement,...context,failure: {name: error.name,message: error.message},diagnostics});throw error;
	}finally
	{clearTimeout(timer);await page.close();}
}

/**
 * Install only the public application name; npm must supply both the runtime dependency and genuine PHP interpreter peer.
 *
 * @param options - Authenticated full author, closed handoff, original programs and genuine upstream engine archive.
 */
export async function installStockTicket(options)
{
	const {handoff,row,inputs,engine,blob,record,environment={}}=options,{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});assert.equal(result.receiptSha256,row.release.receipt);const packs={};for(const pkg of receipt.packages)
	{
		const [a]=pkg.artifacts;assert.deepEqual(a,row.release.archives[pkg.role]);const bytes=await readFile(join(handoff,a.path));assert.deepEqual(identity(bytes),{bytes: a.bytes,sha256: a.sha256});packs[pkg.role]={name: pkg.name,version: pkg.version,bytes,sha256: a.sha256};
	}const {component,runtime,api}=packs,space=await statfs(tmpdir());assert.ok(space.bavail*space.bsize>2*1024**3,"Need 2 GiB before installing the genuine PHP-Wasm engine");const {brickMathRepository,composerFileUrl}=await inputs.load("tests/helpers/brick-math.mjs"),root=await mkdtemp(join(tmpdir(),"lb-stock-ticket-")),app=join(root,"app"),moved=join(root,"moved"),feed=join(root,"feed"),home=join(root,"home"),program=inputs.clients["consumer.php"].toString(),node=blob("tests/fixtures/php-wasm-sync-io-probe/installed-node.mjs"),programs={"consumer.php": sha256(program),"installed.mjs": sha256(inputs.clients["installed.mjs"]),"installed-node.mjs": sha256(node)};try
	{
		await mkdir(app);const npm=await installVerifiedNpmByName(app,[...ticketPackages([component,runtime]),engine],{[component.name]: component.version}),composer=await installZendComposerByName({app,feed,home,archives: [api],brickMathRepository,composerFileUrl});await rm(feed,{recursive: true});await rm(home,{recursive: true});for(const path of [feed,home])await assert.rejects(realpath(path),{code: "ENOENT"});await writeFile(join(app,"installed-node.mjs"),node,{flag: "wx"});await writeFile(join(app,"installed.mjs"),inputs.clients["installed.mjs"],{flag: "wx"});const imports=Object.fromEntries([component.name,runtime.name].map(n=>[n,"/node_modules/"+n+"/index.mjs"]));await writeFile(join(app,"index.html"),'<!doctype html><link rel="icon" href="data:,"><script type="importmap">'+JSON.stringify({imports})+'</script>',{flag: "wx"});await writeFile(join(app,"consumer.php"),program,{flag: "wx"});const vendors=await nativeArtifactPaths(join(app,"vendor")),files=await inventory(app),placements={},executable=await realpath(environment.CHROMIUM_PATH??process.env.LEAN_BRIDGE_CHROMIUM??(await import("playwright")).chromium.executablePath()),chromium=sha256(await readFile(executable));for(const [placement,dir]of [["installed",app],["relocated",moved]])
		{
			if(placement==="installed")await captureZendInstallerFiles(dir,inventory);
			if(placement==="relocated")
			{await rename(app,moved);await assert.rejects(realpath(app),{code: "ENOENT"});}assert.deepEqual(await inventory(dir),files);const deployment=files,runs=[],observations=[],site=await startSiteServer({root: dir,base: "/"});let session;try
			{
				session=await launchInstalledChromium(root,executable);for(const context of stockTicketContexts())
				{
					const caller=program.replace("declare(strict_types=1);","declare(strict_types="+Number(context.strict)+");");let actual;assert.equal(program.split("declare(strict_types=1);").length,2);if(context.host==="Node")
					{
						await writeFile(join(dir,"consumer.php"),caller);let out;try
						{out=await run(process.execPath,["installed-node.mjs",context.mode,context.loading],{cwd: dir,env: {PATH: "/no-producer-tools",HOME: root,LANG: "C.UTF-8",TMPDIR: tmpdir()},timeout: 120000,maxBuffer: 4<<20});}catch(error)
						{await record({placement,...context,failure: {code: error.code??null,signal: error.signal??null,message: error.message},stdout: error.stdout??"",stderr: error.stderr??""});throw error;}await record({placement,...context,stdout: out.stdout,stderr: out.stderr,exit: 0});assert.equal(out.stderr,"");assert.equal(out.stdout,JSON.stringify(stockTicketOutput)+"\n");actual=JSON.parse(out.stdout);
					}else
					{
						const observed=await browserCall({browser: session.browser,address: site.url,app: dir,context,program: caller,vendors,deployment,record,placement});actual=observed.observed;observations.push(observed.browser);
					}runs.push({...context,observed: actual});
				}checkStockTicketRuns(runs);
			}finally
			{
				try
				{await session?.close();}finally
				{await site.close();}
			}await writeFile(join(dir,"consumer.php"),program);assert.deepEqual(await inventory(dir),deployment,"installed files changed during public execution");placements[placement]={runs,browser: observations,deployment: hash(deployment)};console.log("Ticket "+placement+": all 16 public contexts passed");
		}const stock={receipt: result.receiptSha256,tree: row.release.sourceTree,npm,composer,programs,node: sha256(await readFile(process.execPath)),chromium,files,placements,relocated: hash(placements.relocated)};await record({candidate: stock});checkStockTicketInstallation(stock,row);return stock;
	}finally
	{await rm(root,{recursive: true});}
}
