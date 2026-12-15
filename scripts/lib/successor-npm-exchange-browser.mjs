/** @file Execute the original browser callers from separate plain and React dependency graphs after install removal. */
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdir,mkdtemp,readFile,readdir,rename,rm,writeFile} from "node:fs/promises";
import {join,sep} from "node:path";
import {tmpdir} from "node:os";
import {pathToFileURL} from "node:url";
import {sha256} from "../../src/capsule/node.mjs";
import {runFiveBrowserEngines} from "./candidate-five-browser.mjs";
import {installSuccessorNpmSetByName} from "./successor-npm-name-install.mjs";

/**
 * Compare both deployments against the original hosted profile observations in all three engines.
 *
 * @param options - Inputs from the independent archive inspection.
 * @param options.cwd - Clean product checkout with locked tooling.
 * @param options.handoff - Authenticated package set for this route and build.
 * @param options.files - Public client files from the product, keyed by installed filename.
 * @param options.pkg - Public component name.
 * @param options.report - Original installed caller source and Wasm hashes.
 * @param options.engines - Original observations to compare per engine and execution context.
 * @param [options.workshop] - Run the thread-enabled host object fixture, with its dedicated worker and public entry point.
 * @param [options.delivery] - Explicit delivery caller directory and expected observations for a consumer-only Workshop run.
 * @param [options.resolveSource] - Resolve verifier-owned public programs to their files, before their digests are checked.
 * @param [options.isolatedReact] - Test only the mounted React component in this installation when a terminal guest fault cannot be run twice in one realm. Plain and worker run separately.
 */
export async function runNamedExchangeBrowsers({cwd,handoff,files,pkg,report,engines,workshop=false,delivery,resolveSource,isolatedReact=false})
{
	if(isolatedReact)assert.ok(!workshop&&!delivery);
	if(delivery)assert.equal(workshop,true);
	const req=createRequire(join(cwd,"package.json")),pw=req("playwright"),{build}=await import(pathToFileURL(req.resolve("vite")).href);
	const load=p=>import(pathToFileURL(join(cwd,p)).href),{startSiteServer}=await load("site/serve.mjs");
	const {browserFrameworkArchives}=await load("tests/helpers/type-corpus-browser.mjs"),lock=JSON.parse(await readFile(join(cwd,"package-lock.json")));
	const scratch=await mkdtemp(join(tmpdir(),"npm-exchange-browser-")),out={};
	try
	{
		for(const kind of ["plain","react"])
		{
			const react=kind==="react",app=join(scratch,kind),base=join(scratch,"feed");await mkdir(app);
			const framework=react?await browserFrameworkArchives(base):[],resolved=await installSuccessorNpmSetByName(app,handoff,pkg,react?{base,framework,lock}:undefined);
			const originals={};
			for(const [name,path] of Object.entries(files))
			{
				const src=resolveSource?resolveSource(path):delivery?join(delivery.directory,path):join(cwd,"tests/fixtures",path);
				const bytes=await readFile(src);originals[name]=sha256(bytes);await writeFile(join(app,name),bytes,{flag: "wx"});
			}
			assert.deepEqual(originals,report.sourceHashes);
			const entry=react?(workshop?"object-react.mjs":"page.mjs"):"plain.mjs";
			if(!react)await writeFile(join(app,entry),await readFile(new URL(delivery?"../fixtures/npm-delivery-plain.mjs":workshop?"../fixtures/npm-workshop-plain.mjs":"../fixtures/npm-exchange-plain.mjs",import.meta.url)),{flag: "wx"});
			const entrySha256=sha256(await readFile(join(app,entry)));
			const script=workshop&&react?'<script type="module">import {exercisePage} from "./object-react.mjs";recordReady.resolve(exercisePage)</script>':'<script type="module" src="./'+entry+'"></script>';
			const mount=workshop?'<main id="component"></main>':'<main></main>';
			await writeFile(join(app,"index.html"),'<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,">'+mount+'<script>globalThis.recordReady=Promise.withResolvers();onerror=e=>recordReady.reject(String(e));onunhandledrejection=e=>recordReady.reject(String(e.reason))</script>'+script,{flag: "wx"});
			const imported=new Set(),installed=join(app,"node_modules")+sep;
			const checkImport=id=>{
				if(!id.startsWith("\0")&&id.includes(sep+"node_modules"+sep))
				{assert.ok(id.startsWith(installed),"Foreign installed import: "+id);imported.add(id.slice(installed.length));}
				return null;
			};
			const guard=()=>({name: "require-workshop-install",load: checkImport});
			const guardImports=workshop||isolatedReact;
			await build({root: app,configFile: false,envDir: false,publicDir: false,logLevel: "error",plugins: guardImports?[guard()]:[],worker: {format: "es",plugins: ()=>guardImports?[guard()]:[]},build: {target: "esnext",assetsInlineLimit: 0,minify: false}});
			if(guardImports)for(const name of Object.keys(resolved.packages))assert.ok([...imported].some(id=>id.startsWith(name+"/")),"Unused dependency "+name);
			const site=join(scratch,kind+"-site"),moved=join(scratch,kind+"-moved");await rename(join(app,"dist"),site);await rm(app,{recursive: true});
			const assets=async dir=>{
				const root=join(dir,"assets"),names=(await readdir(root)).filter(f=>f.endsWith(".wasm"));
				return [...new Set(await Promise.all(names.map(async name=>sha256(await readFile(join(root,name))))))].sort();
			};
			const hashes=await assets(site);assert.deepEqual(hashes,report.installedBytes);
			const run=dir=>runFiveBrowserEngines(dir,pw,startSiteServer,v=>{
				if(delivery)
{delivery.check(kind,v);return;}
				assert.deepEqual(Object.keys(v).sort(),react?(isolatedReact?["react"]:workshop?["page","react","text","worker"]:["page","react","worker"]):["page","worker"]);
			},workshop);
			const first=await run(site);await rename(site,moved);assert.deepEqual(await assets(moved),hashes);
			const relocated=await run(moved);assert.deepEqual(relocated,first);
			if(!delivery)for(const [engine,row] of Object.entries(first))
			{
				const expected=engines[engine].observations;
				for(const [host,value] of Object.entries(row.observations))assert.deepEqual(value,expected[host],kind+"/"+engine+"/"+host);
			}
			out[kind]={resolved,framework,entrySha256,assets: hashes,first,relocated};
		}
	}
	finally
	{await rm(scratch,{recursive: true});}
	return out;
}
