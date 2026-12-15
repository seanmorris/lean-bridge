/** @file Install actual consumer packages offline, move the installation, and serve only its emitted bundle. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {runCleanStockApplication} from "./stock-clean-exec.mjs";
import {mkdir,readFile,readdir,realpath,rename,rm,writeFile} from "node:fs/promises";
import {createRequire} from "node:module";
import {dirname,join,sep} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../../src/build/native-artifacts.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {gapProjects} from "./candidate-npm-gap-archives.mjs";
import {gapClientFiles,gapResult,gapTyped,cursorPressureFiles,cursorPressureResult} from "./candidate-npm-gap-clients.mjs";
import {runFiveBrowserEngines} from "./candidate-five-browser.mjs";
import {installSuccessorNpmSetByName,installSuccessorNpmPeersByName} from "./successor-npm-name-install.mjs";

/**
 * Verify installed bytes, not just receipt metadata, and execute JS, emitted TS, page, mounted React and a module worker.
 *
 * @param options - A pinned candidate checkout, fresh consumer workspace, verified archives, and optional Node-only replay.
 * @param options.cwd - Candidate checkout with pinned downstream tools.
 * @param options.work - Fresh directory outside both author and release.
 * @param options.module - Project to install.
 * @param options.set - Original package-set directory.
 * @param options.facts - Independently checked package hashes.
 * @param options.peerSet - Gauge only: independent Inspector release directory.
 * @param options.peer - Gauge only: verified Inspector hashes.
 * @param options.nodeOnly - Skip browser builds and execution for the independent local replay.
 * @param options.named - Resolve public component names and let npm supply the common runtime.
 * @param [options.cursorPressure] - Exercise genuine pending-pull cancellation and simultaneous requests on the installed async iterator.
 */
export async function executeNpmGapConsumers({cwd,work,module,set,facts,peerSet,peer,nodeOnly=false,named=false,cursorPressure=false})
{
	const threaded=module==="Workshop",req=createRequire(join(cwd,"package.json")),load=p=>import(pathToFileURL(join(cwd,p)).href);
	if(cursorPressure)assert.ok(threaded&&named);
	const result=alt=>cursorPressure?cursorPressureResult(alt):gapResult(module,alt);
	assert.equal(Boolean(peer && peerSet),module==="Gauge");if(peer) assert.deepEqual([peer.runtime,peer.broker],[facts.runtime,facts.broker]);
	const root=fileURLToPath(new URL("../../",import.meta.url)),app=join(work,"install"),moved=join(work,"moved"),site=join(work,"site");
	const npm=await realpath(join(dirname(process.execPath),"npm")),tsc=req.resolve("typescript/lib/tsc"),tree={},archives=[];
	const clean={PATH: dirname(process.execPath),HOME: work,TMPDIR: work,LC_ALL: "C",npm_config_userconfig: "/dev/null",npm_config_update_notifier: "false"};
	const noTools={...clean,PATH: "/no-author-tools"},run=(dir,args,env)=>execFileSync(process.execPath,args,{cwd: dir,env,encoding: "utf8",timeout: 150000}).trim();
	await mkdir(app);
	for(const [name,base,archive] of [[gapProjects[module].name,set,facts.component],["@lean-bridge/runtime",set,facts.runtime],...peer?[[gapProjects.Inspector.name,peerSet,peer.component]]:[]])
	{
		const path=join(base,archive.path),bytes=await readFile(path);assert.equal(sha256(bytes),archive.sha256);
		archives.push(path);tree[name]=Object.fromEntries([...readClosedPackageTarGz(bytes,{root: "package",maxInput: 24<<20,maxBytes: 80<<20})].map(([k,b])=>[k,sha256(b)]));
	}
	const verify=async root=>{for(const [name,expected] of Object.entries(tree))
	{const pkg=join(root,"node_modules",name),actual={};for(const f of await nativeArtifactPaths(pkg)) actual[f]=sha256(await readFile(join(pkg,f)));assert.deepEqual(actual,expected,name);}};
	let resolved;
	if(named)
	{
		const lock=JSON.parse(await readFile(join(cwd,"package-lock.json")));
		const react=nodeOnly?null:{base: work,framework: await (await load("tests/helpers/type-corpus-browser.mjs")).browserFrameworkArchives(work),lock};
		const pkg=gapProjects[module].name;
		resolved=peer?await installSuccessorNpmPeersByName(app,set,pkg,peerSet,gapProjects.Inspector.name,react):await installSuccessorNpmSetByName(app,set,pkg,react);
		assert.equal(Object.hasOwn(resolved.direct,"@lean-bridge/runtime"),false);
	}
	else
	{
		await writeFile(join(app,"package.json"),'{"type":"module","private":true}');
		const frameworks=nodeOnly?[]:await (await load("tests/helpers/javascript-ledger-delivery.mjs")).ledgerFrameworkArchives(work);
		run(app,[npm,"install","--offline","--ignore-scripts","--no-audit","--no-fund","--cache",join(work,"empty-cache"),...archives,...frameworks],clean);
	}
	await verify(app);const sources={};
	for(const [name,p] of Object.entries(cursorPressure?cursorPressureFiles:gapClientFiles(module)))
	{
		const newClient=p.startsWith("tests/fixtures/candidate-npm-gap-clients/"),bytes=await readFile(join(newClient?root:cwd,p));
		if(!newClient) assert.deepEqual(execFileSync("git",["show","HEAD:"+p],{cwd}),bytes);
		sources[name]=sha256(bytes);await writeFile(join(app,name),bytes);
	}
	const driver='import {exercise} from "./calls.mjs";\n'+(threaded?'import {closeTaskRuntime} from "@lean-bridge/runtime"; try {console.log(JSON.stringify(await exercise(false)));} finally {await closeTaskRuntime();}':'console.log(JSON.stringify(exercise(false)));')+"\n";
	await writeFile(join(app,"client.mjs"),driver);
	await writeFile(join(app,"tsconfig.json"),canonicalJson({files: Object.keys(sources).filter(n=>n.endsWith(".mts")),compilerOptions: {strict: true,types: [],target: "ES2022",module: "NodeNext",lib: ["ES2024","DOM"]}}));
	run(app,[tsc,"-p","tsconfig.json"],noTools);const emitted=sha256(await readFile(join(app,"typed.mjs")));
	const execute=dir=>{
		const invoke=file=>runCleanStockApplication(process.execPath,[file],{cwd: dir,env: noTools,timeout: 150000,maxBuffer: 1<<20}).trim();
		const js=JSON.parse(invoke("client.mjs")),typed=JSON.parse(invoke("typed.mjs"));
		assert.deepEqual(js,result(false));assert.deepEqual(typed,cursorPressure?result(false):gapTyped(module));
		if(peer) assert.equal(invoke("original-typed.mjs"),"typed record reached independent peer");return {js,typed};
	};
	const before=execute(app);await rename(app,moved);await verify(moved);const after=execute(moved);assert.deepEqual(after,before);
	const installed={before,after,emitted,driver: sha256(driver),sources,compiler: sha256(await readFile(req.resolve("typescript/lib/_tsc.js"))),tsc: req("typescript/package.json").version,...named?{resolved}:{}};
	if(nodeOnly) return installed;
	const deps=join(moved,"node_modules")+sep,audit=()=>({name: "gap-installed-only",load: id=>{if(!id.startsWith("\0") && id.includes(sep+"node_modules"+sep)) assert.ok(id.startsWith(deps),id);return null;}});
	await writeFile(join(moved,"index.html"),'<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><main></main><script>globalThis.recordReady=Promise.withResolvers();onerror=e=>recordReady.reject(String(e));onunhandledrejection=e=>recordReady.reject(String(e.reason))</script><script type="module" src="./page.mjs"></script>');
	const {build}=await import(pathToFileURL(req.resolve("vite")).href);
	await build({root: moved,configFile: false,publicDir: false,envDir: false,logLevel: "error",plugins: [audit()],worker: {format: "es",plugins: ()=>[audit()]},build: {target: "esnext",minify: false,assetsInlineLimit: 0}});
	await rename(join(moved,"dist"),site);await rm(moved,{recursive: true});
	const list=await readdir(join(site,"assets")),hashes=await Promise.all(list.filter(n=>n.endsWith(".wasm")).map(async n=>sha256(await readFile(join(site,"assets",n)))));
	const wasm=[...new Set(hashes)].sort();assert.deepEqual(wasm,[...new Set([facts.side,facts.main,...peer?[peer.side,peer.broker]:[]])].sort());
	const check=o=>assert.deepEqual(o,{page: result(false),react: result(true),worker: result(true)});
	const {startSiteServer}=await load("site/serve.mjs");
	const visit=dir=>runFiveBrowserEngines(dir,req("playwright"),startSiteServer,check,threaded);
	const engines=await visit(site);
	if(!cursorPressure)return {...installed,wasm,engines};
	const relocatedSite=join(work,"relocated-site");await rename(site,relocatedSite);const relocated=await visit(relocatedSite);
	assert.deepEqual(relocated,engines);return {...installed,wasm,engines,relocated};
}
