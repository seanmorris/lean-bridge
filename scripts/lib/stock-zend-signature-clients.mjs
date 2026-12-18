/** @file Install by the public npm and Composer names and run both PHP programs in Node and a bundled browser. */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {mkdir,mkdtemp,readFile,realpath,rename,rm,statfs,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,sep} from "node:path";
import {promisify} from "node:util";
import {build} from "vite";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {copiedPhpPackages} from "./successor-php-wasm-install.mjs";
import {installVerifiedNpmByName} from "./candidate-zend-npm-install.mjs";
import {installZendComposerByName} from "./candidate-zend-worker-deploy.mjs";
import {wrapSignaturePhp,zendSignatureRequest,zendSignatureSettings} from "./candidate-zend-signatures.mjs";
import {zendFinSettings,zendFinRequest,zendFinBoundarySource} from "./candidate-zend-direct-fin.mjs";
import {phpProofZendSettings,phpProofRequest} from "./repaired-php-proof-inputs.mjs";
import {zendSubtypeSettings} from "./candidate-zend-subtype.mjs";
import {zendFinPhases} from "./candidate-zend-direct-fin-replay.mjs";
import {checkStockZendInstallationResult,checkStockZendExecutions} from "./stock-zend-signature-results.mjs";
import {browserPhpWasmCorpus} from "../../tests/helpers/type-corpus-php-wasm-browser.mjs";
const hash=v=>sha256(canonicalJson(v)),run=promisify(execFile);
const drivers={"driver.mjs": "php-wasm","node.mjs": "php-wasm-node","browser.mjs": "php-wasm-browser"};
const index='<!doctype html><html><head><link rel="icon" href="data:,"></head><body><script type="module" src="./browser.mjs"></script></body></html>';
/**
 * Exercise the PHP-Wasm signature callers in weak and strict typing modes.
 *
 * @param dir - Working directory for the selected host.
 * @param mode - Installation or execution mode under test.
 * @param id - Identifier of the selected test suite.
 * @param component - Published component package.
 * @param rows - Recorded observations by author route.
 * @param libs - Expected deployed libraries.
 * @param browser - Browser configuration for the PHP-Wasm client.
 * @param src - Public source for the generated application.
 * @param environment - Process environment supplied to the build.
 * @param adapt - Generate PHP source for the selected typing mode.
 */
async function exercise(dir,mode,id,component,rows,libs,browser,src,environment,adapt)
{
	for(const strict of ["weak","strict"])await writeFile(join(dir,strict+".php"),adapt(mode,src,strict));
	const calls=[],files={};
	for(const arrangement of ["embedded","composer"])for(const loading of ["startup","lazy"])for(const lexical of ["weak","strict"])
	{
		const out=await run(process.execPath,["node.mjs",arrangement,loading,lexical,component],{cwd: dir,env: {PATH: "/no-author-tools",HOME: dir,LANG: "C.UTF-8",TMPDIR: tmpdir()},timeout: 180000});
		assert.equal(out.stderr,"");calls.push({realm: "node",arrangement,loading,mode: lexical,...JSON.parse(out.stdout)});
	}
	const observed=await browser({deployment: dir,library: {id},environment
		, t: {
		/** Discard test runner diagnostics when replaying the browser outside the test harness. */
			diagnostic(){}
		}
	});
	for(const c of observed.executions)for(const req of c.requests)
	{
		if(Object.hasOwn(files,req.path))continue;
		const path=await realpath(join(dir,req.path));assert.ok(path.startsWith(dir+sep));
		const raw=await readFile(path);files[req.path]={bytes: raw.length,sha256: sha256(raw)};
	}
	calls.push(...observed.executions);
	for(const c of calls)zendFinPhases(c,libs,files);
	const at=c=>[c.realm,c.arrangement,c.loading,c.mode].join("/");
	const executions=calls.map(c=>({at: at(c),observation: c.observation})).sort((a,b)=>a.at.localeCompare(b.at));
	checkStockZendExecutions(id,mode,executions);assert.deepEqual(executions,rows.executions);
	assert.equal(sha256(src),rows.source);
	const phases=calls.map(c=>[at(c),c.phases.map(v=>[v.stage,[...v.libraries].sort()])]).sort((a,b)=>a[0].localeCompare(b[0]));
	return {program: rows.source,executions,phases: hash(phases),served: hash(files),chromium: observed.executableSha256};
}
/**
 * Run exact archive installs with either real historical trials or an explicitly compiler-only specimen.
 *
 * @param options - Frozen inputs, actual package identities and downstream execution environment.
 */
export async function installStockZendSignatures(options)
{
	const {id,handoff,inputs,records,specimen,engine,blob,environment}=options;
	assert.notEqual(Boolean(records),Boolean(specimen),"Supply actual historical trials or an explicit compiler-only specimen, not both");
	const {release,expectations,packages}=specimen??{release: records.first.trial.release,expectations: records.first.trial.clients["php-wasm"].rows,packages: records.first.packages},p=packages.zend;
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
	assert.equal(result.receiptSha256,release.receipt);
	const packs={};for(const entry of receipt.packages)
	{
		const [a]=entry.artifacts;assert.deepEqual(a,release.archives[entry.role]);assert.equal(a.sha256,p.archives[entry.role]);
		packs[entry.role]={name: entry.name,version: entry.version,bytes: await readFile(join(handoff,a.path)),sha256: a.sha256};
	}
	const direct=id==="direct-fin",proof=id==="proof",subtype=id==="direct-subtype",callback=id.startsWith("callback-"),{component,api,runtime}=packs,c=(callback?inputs.settings:subtype?zendSubtypeSettings:proof?phpProofZendSettings:direct?zendFinSettings:zendSignatureSettings(id))["php-wasm"];
	const {phpWasmFinConsumer}=direct?await inputs.load("tests/helpers/php-wasm-fin-fixtures.mjs"):{};
	const adapt=(which,b,mode)=>callback?inputs.adapt(b,mode):direct?(which==="original"?phpWasmFinConsumer(b.toString(),mode):zendFinBoundarySource(b,mode)):wrapSignaturePhp(b,mode);
	assert.deepEqual([component.name,api.name],[c.npm.name,c.composer.name]);
	const space=await statfs(tmpdir());assert.ok(space.bavail*space.bsize>2*1024**3,"Need 2 GiB free for a stock PHP-Wasm install");
	const {brickMathRepository,composerFileUrl}=await inputs.load("tests/helpers/brick-math.mjs");
	const root=await mkdtemp(join(tmpdir(),"lb-named-zend-signature-")),app=join(root,"app"),moved=join(root,"moved"),feed=join(root,"feed"),home=join(root,"home");
	try
	{
		await mkdir(app);
		const npm=await installVerifiedNpmByName(app,[...copiedPhpPackages(component.name,[component,runtime]),engine],{[component.name]: component.version});
		const composer=await installZendComposerByName({app,feed,home,archives: [api],brickMathRepository,composerFileUrl});
		assert.deepEqual([npm.packages[component.name].integrity,npm.packages[runtime.name].integrity,composer.packages[api.name].shasum],[p.locks.component,p.locks.runtime,p.locks.api]);
		await rm(feed,{recursive: true});await rm(home,{recursive: true});
		for(const [name,path] of Object.entries(drivers))
		{
			const b=blob("tests/fixtures/type-corpus/consumers/"+path+".mjs");assert.equal(sha256(b),p.drivers[name]);await writeFile(join(app,name),b,{flag: "wx"});
		}
		for(const arrangement of ["embedded","composer"])await writeFile(join(app,"request-"+arrangement+".json"),callback||subtype?inputs.request(arrangement):proof?phpProofRequest(arrangement):direct?zendFinRequest(arrangement):zendSignatureRequest(id,arrangement),{flag: "wx"});
		await writeFile(join(app,"index.html"),index,{flag: "wx"});
		const entry=join(app,"entry.mjs");await writeFile(entry,"export { default as api } from "+JSON.stringify(component.name)+";\n",{flag: "wx"});
		await build({root: app,configFile: false,publicDir: false,logLevel: "silent",base: "./",build: {outDir: "bundled",assetsInlineLimit: 0,modulePreload: false,rollupOptions: {input: entry,preserveEntrySignatures: "strict",output: {entryFileNames: "consumer.mjs"}}}});
		await rm(entry);
		const stages={};for(const [stage,dir] of [["installed",app],["relocated",moved]])
		{
			if(stage==="relocated")
			{await rename(app,moved);await assert.rejects(realpath(app),{code: "ENOENT"});}
			const programs={};for(const [i,which] of ["original","boundary"].entries())
			{
				const row=expectations[i];assert.equal(row.id,which);
				const b=(i?inputs.bounds:inputs.client)["php-wasm"];
				programs[which]=await exercise(dir,which,id,component.name,row,p.libs,browserPhpWasmCorpus,b,environment,adapt);
			}
			stages[stage]=programs;console.log(id+" "+stage+": both callers passed all 12 PHP execution modes");
		}
		assert.deepEqual(stages.relocated,stages.installed);
		const record={receipt: result.receiptSha256,tree: release.sourceTree,npm,composer,drivers: p.drivers,node: sha256(await readFile(process.execPath)),installed: stages.installed,relocated: hash(stages.relocated)};
		checkStockZendInstallationResult(id,record,p,{release,expectations});return record;
	}finally
	{await rm(root,{recursive: true});}
}
