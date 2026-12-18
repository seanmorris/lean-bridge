/** @file Install the real standalone Gauge/Sidekick packages and run the unchanged ordinary PHP application in both public hosts and loaders. */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdir,mkdtemp,readFile,realpath,rename,rm,statfs,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,sep} from "node:path";
import {promisify} from "node:util";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../../src/build/native-artifacts.mjs";
import {startSiteServer} from "../../site/serve.mjs";
import {launchInstalledChromium} from "../../tests/helpers/javascript-wasm-installed-browser.mjs";
import {captureZendInstallerFiles} from "./stock-zend-install-metadata.mjs";
import {zendNpmPackages,installVerifiedNpmByName,copiedEngineIntegrity} from "./candidate-zend-npm-install.mjs";
import {zendWorkerDeployInputs,installZendComposerByName} from "./candidate-zend-worker-deploy.mjs";
import {stockGaugeContexts,stockGaugeExpected} from "./stock-zend-gauge-results.mjs";
const hash=v=>sha256(canonicalJson(v)),identity=b=>({bytes: b.length,sha256: sha256(b)}),run=promisify(execFile),profile="php-wasm-zend-host-io-v1";
/**
 * Inventory every regular installed application file; reject symlinked external hosts or dependencies.
 *
 * @param root - Source-free installed application root.
 */
async function inventory(root)
{
	const files={};for(const path of await nativeArtifactPaths(root))files[path]=identity(await readFile(join(root,path)));return files;
}
/**
 * Preserve actual browser observations before validating expected output, including failures with successful-looking stdout.
 *
 * @param options - Live loopback browser, unchanged program and actual installed file inventory.
 */
async function browserCall(options)
{
	const {browser,address,app,mode,program,vendors,files,record,placement}=options,page=await browser.contexts()[0].newPage(),diagnostics=[],paths=new Set(),origin=new URL(address).origin;let timer;page.on("console",m=>{if(["warning","error"].includes(m.type()))diagnostics.push(m.type()+": "+m.text());});page.on("pageerror",e=>diagnostics.push("pageerror: "+e.message));page.on("requestfailed",r=>diagnostics.push("requestfailed: "+r.url()));page.on("response",r=>{if(r.status()!==200)diagnostics.push("HTTP "+r.status()+": "+r.url());else paths.add(decodeURIComponent(new URL(r.url()).pathname).slice(1)||"index.html");});await page.route("**/*",r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());try
	{
		await page.goto(address);const pending=page.evaluate(async({mode,program,vendors})=>{
			if(globalThis.crossOriginIsolated)throw new Error("Unexpected isolated page");const {PhpWeb}=await import("/node_modules/php-wasm/PhpWeb.mjs"),{exercise}=await import("/installed.mjs");return exercise(PhpWeb,mode,program,vendors,async file=>{const r=await fetch("/"+file);if(!r.ok)throw new Error(file+": "+r.status);return new Uint8Array(await r.arrayBuffer());});
		},{mode,program,vendors}),deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error("Installed Gauge browser application timed out")),120000);}),observed=await Promise.race([pending,deadline]),requests=[];for(const path of [...paths].sort())
		{
			const resolved=await realpath(join(app,path));assert.ok(resolved.startsWith(app+sep));const actual=identity(await readFile(resolved));assert.deepEqual(actual,files[path]);requests.push({path,...actual});
		}await record({placement,host: "Chromium",mode,observed,requests,diagnostics});assert.deepEqual(observed,stockGaugeExpected);assert.deepEqual(diagnostics,[]);return {run: {host: "Chromium",mode,...observed},browser: {mode,requests,diagnostics}};
	}catch(error)
	{
		await record({placement,host: "Chromium",mode,failure: {name: error.name,message: error.message},diagnostics});throw error;
	}finally
	{clearTimeout(timer);await page.close();}
}

/**
 * Keep the Lean runtime transitive while the host application explicitly chooses the genuine PHP interpreter.
 *
 * @param options - Complete authentic component pair, unchanged programs, upstream interpreter and raw observation recorder.
 */
export async function installStockGauge(options)
{
	const {primaryHandoff,peerHandoff,primary,peer,inputs,engine,record,environment={}}=options,space=await statfs(tmpdir());assert.ok(space.bavail*space.bsize>2*1024**3,"Need 2 GiB before installing the genuine PHP-Wasm application host");assert.deepEqual([engine.name,engine.version,engine.sha256,engine.integrity],["php-wasm","0.1.0","b363674a16c557719098484d846a4f192a95226dd19b0e3cb244c81c24a73d9e",copiedEngineIntegrity]);assert.equal("sha512-"+createHash("sha512").update(engine.bytes).digest("base64"),copiedEngineIntegrity);const deploy=await zendWorkerDeployInputs(primaryHandoff,peerHandoff,profile),packages=zendNpmPackages(deploy.npm,profile),direct=Object.fromEntries([...packages.filter(p=>p.name!=="@lean-bridge/runtime").map(p=>[p.name,p.version]),[engine.name,engine.version]]),{brickMathRepository,composerFileUrl}=await inputs.load("tests/helpers/brick-math.mjs"),root=await mkdtemp(join(tmpdir(),"lb-stock-gauge-")),app=join(root,"app"),moved=join(root,"moved"),feed=join(root,"feed"),home=join(root,"home"),program=inputs.clients["consumer.php"].toString(),programs=Object.fromEntries(Object.entries(inputs.clients).map(([name,bytes])=>[name,sha256(bytes)]));try
	{
		await mkdir(app);const npm=await installVerifiedNpmByName(app,[...packages,engine],direct,true),composer=await installZendComposerByName({app,feed,home,archives: deploy.composer,brickMathRepository,composerFileUrl});await rm(feed,{recursive: true});await rm(home,{recursive: true});for(const path of [feed,home])await assert.rejects(realpath(path),{code: "ENOENT"});for(const [source,target]of [["consumer.php","gauge.php"],["installed.mjs","installed.mjs"],["node.mjs","node.mjs"]])await writeFile(join(app,target),inputs.clients[source],{flag: "wx"});const names=Object.keys(npm.packages).filter(n=>n!=="php-wasm"),imports=Object.fromEntries(names.map(n=>[n,"/node_modules/"+n+"/index.mjs"]));await writeFile(join(app,"index.html"),'<!doctype html><link rel="icon" href="data:,"><script type="importmap">'+JSON.stringify({imports})+'</script>',{flag: "wx"});const vendors=(await nativeArtifactPaths(join(app,"vendor"))).map(p=>"vendor/"+p);await writeFile(join(app,"vendor-files.json"),JSON.stringify(vendors),{flag: "wx"});const files=await inventory(app),placements={},executable=await realpath(environment.CHROMIUM_PATH??process.env.LEAN_BRIDGE_CHROMIUM??(await import("playwright")).chromium.executablePath()),chromium=sha256(await readFile(executable));for(const [placement,dir]of [["installed",app],["relocated",moved]])
		{
			if(placement==="installed")await captureZendInstallerFiles(dir,inventory);
			if(placement==="relocated")
			{await rename(app,moved);await assert.rejects(realpath(app),{code: "ENOENT"});}assert.deepEqual(await inventory(dir),files);const runs=[],observed=[],site=await startSiteServer({root: dir,base: "/"});let session;try
			{
				session=await launchInstalledChromium(root,executable);for(const context of stockGaugeContexts())
				{
					if(context.host==="Node")
					{
						let out;try
						{out=await run(process.execPath,["node.mjs",context.mode],{cwd: dir,env: {PATH: "/no-producer-tools",HOME: root,LANG: "C.UTF-8",TMPDIR: tmpdir()},timeout: 120000,maxBuffer: 4<<20});}catch(error)
						{await record({placement,...context,failure: {code: error.code??null,signal: error.signal??null,message: error.message},stdout: error.stdout??"",stderr: error.stderr??""});throw error;}await record({placement,...context,stdout: out.stdout,stderr: out.stderr,exit: 0});assert.equal(out.stderr,"");const actual=JSON.parse(out.stdout);assert.deepEqual(actual,stockGaugeExpected);runs.push({...context,...actual});
					}else
					{
						const result=await browserCall({browser: session.browser,address: site.url,app: dir,mode: context.mode,program,vendors,files,record,placement});runs.push(result.run);observed.push(result.browser);
					}
				}
			}finally
			{
				try
				{await session?.close();}finally
				{await site.close();}
			}assert.deepEqual(await inventory(dir),files);placements[placement]={runs,browser: observed,deployment: hash(files)};console.log("Gauge "+placement+": both components passed all four original public contexts");
		}const stock={receipts: {primary: primary.release.receipt,peer: peer.release.receipt},npm,composer,programs,node: sha256(await readFile(process.execPath)),chromium,files,placements,relocated: hash(placements.relocated)};await record({candidate: stock});return stock;
	}finally
	{await rm(root,{recursive: true});}
}
