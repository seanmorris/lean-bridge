/** @file Execute the complete original corpus in a plain page, worker and mounted React app, then move each static build. */
import assert from "node:assert/strict";
import {mkdir,readFile,readdir,rename,rm,writeFile} from "node:fs/promises";
import {createRequire} from "node:module";
import {join,sep} from "node:path";
import {pathToFileURL} from "node:url";
import {sha256} from "../../src/capsule/node.mjs";
import {corpusPackages,npmCorpusClients} from "./candidate-npm-corpus.mjs";
import {runFiveBrowserEngines} from "./candidate-five-browser.mjs";
import {checkFieldResolution} from "./successor-npm-field-positions.mjs";
import {installSuccessorNpmByName} from "./successor-npm-name-install.mjs";

/**
 * Source actually bundled by the downstream application.
 *
 * @param suite - The exact public caller and package to invoke.
 * @param kind - Plain page and worker, or the mounted React application.
 */
export function corpusBrowserEntries(suite,kind)
{
	assert.ok(Object.hasOwn(corpusPackages,suite)&&["plain","react"].includes(kind));
	const [pkg]=corpusPackages[suite],{check}=npmCorpusClients[suite];
	const invoke='import * as api from '+JSON.stringify(pkg)+';\nimport { '+check+' as check } from "./original.mjs";\n';
	if(kind==="react")return {entry: invoke+'import {createElement,useEffect} from "react";import {createRoot} from "react-dom/client";\n'
		+'globalThis.recordReady.resolve(async()=>{const root=createRoot(document.querySelector("main"));try{return {react:await new Promise((resolve,reject)=>{function App(){useEffect(()=>{try{resolve(check(api));}catch(e){reject(e);}},[]);return createElement("p",null,"Checking");}root.render(createElement(App));})};}finally{root.unmount();}});'};
	return {
		worker: invoke+'postMessage(check(api));'
		, entry: invoke+'globalThis.recordReady.resolve(async()=>{const w=new Worker(new URL("./worker.mjs",import.meta.url),{type:"module"});try{const pending=new Promise((resolve,reject)=>{w.onmessage=e=>resolve(e.data);w.onerror=e=>reject(new Error(e.message));});return {page:check(api),worker:await pending};}finally{w.terminate();}});'
	};
}

/**
 * Run the exhaustive public caller exactly once per realm and deployment. The independent
 * relocation gets a fresh browser context; a cached observation cannot satisfy it.
 *
 * @param options - Exact package pair, source, browser tooling, lock and original package identities.
 */
export async function relocatedNpmCorpusBrowsers(options)
{
	const {cwd,scratch,handoff,suite,caller,load,lock,facts}=options,[pkg]=corpusPackages[suite],{outcome}=npmCorpusClients[suite];
	const req=createRequire(join(cwd,"package.json")),pw=req("playwright"),{build}=await import(pathToFileURL(req.resolve("vite")));
	const {startSiteServer}=await load("site/serve.mjs"),{browserFrameworkArchives}=await load("tests/helpers/type-corpus-browser.mjs");
	const sites={};for(const kind of ["plain","react"])
	{
		const react=kind==="react",app=join(scratch,"web-"+kind),base=join(scratch,"web-feed");await mkdir(app);
		const framework=react?await browserFrameworkArchives(base):[],resolved=await installSuccessorNpmByName(app,handoff,pkg,react?{base,framework,lock}:undefined);
		checkFieldResolution(pkg,resolved,facts,framework);await writeFile(join(app,"original.mjs"),caller);
		const {entry,worker}=corpusBrowserEntries(suite,kind);
		if(worker)await writeFile(join(app,"worker.mjs"),worker);
		await writeFile(join(app,"entry.mjs"),entry);
		await writeFile(join(app,"index.html"),'<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><main></main><script>globalThis.recordReady=Promise.withResolvers();onerror=e=>recordReady.reject(String(e));onunhandledrejection=e=>recordReady.reject(String(e.reason))</script><script type="module" src="./entry.mjs"></script>');
		const modules=new Set(),prefix=join(app,"node_modules")+sep;
		const checkModule=id=>{
			if(!id.startsWith("\0")&&id.includes(sep+"node_modules"+sep))
			{assert.ok(id.startsWith(prefix),"Foreign installed import: "+id);modules.add(id.slice(prefix.length));}
			return null;
		};
		const guard=()=>({name: "require-corpus-install",load: checkModule});
		await build({root: app,configFile: false,envDir: false,publicDir: false,logLevel: "error",plugins: [guard()],worker: {format: "es",plugins: ()=>[guard()]},build: {target: "esnext",assetsInlineLimit: 0,minify: false}});
		for(const name of Object.keys(resolved.packages))assert.ok([...modules].some(m=>m.startsWith(name+"/")),"Unused dependency: "+name);
		const dir=join(scratch,"site-"+kind),moved=dir+"-relocated";await rename(join(app,"dist"),dir);await rm(app,{recursive: true});
		const assets=async root=>{
			const where=join(root,"assets"),files=(await readdir(where)).filter(n=>n.endsWith(".wasm"));
			return [...new Set(await Promise.all(files.map(async n=>sha256(await readFile(join(where,n))))))].sort();
		};
		const expected=react?{react: outcome}:{page: outcome,worker: outcome},hashes=[facts.wasm,facts.core].sort();
		const run=async root=>{assert.deepEqual(await assets(root),hashes);return runFiveBrowserEngines(root,pw,startSiteServer,o=>assert.deepEqual(o,expected),false,240000);};
		const first=await run(dir);await rename(dir,moved);const relocated=await run(moved);assert.deepEqual(relocated,first);
		sites[kind]={resolved,framework,entry: sha256(entry),assets: hashes,first,relocated};
	}
	return sites;
}
