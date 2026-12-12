/** @file Execute the original browser callers from separate plain and React dependency graphs after install removal. */
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdir,mkdtemp,readFile,readdir,rename,rm,writeFile} from "node:fs/promises";
import {join} from "node:path";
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
 */
export async function runNamedExchangeBrowsers({cwd,handoff,files,pkg,report,engines})
{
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
				const bytes=await readFile(join(cwd,"tests/fixtures",path));originals[name]=sha256(bytes);await writeFile(join(app,name),bytes,{flag: "wx"});
			}
			assert.deepEqual(originals,report.sourceHashes);
			const entry=react?"page.mjs":"plain.mjs";
			if(!react)await writeFile(join(app,entry),await readFile(new URL("../fixtures/npm-exchange-plain.mjs",import.meta.url)),{flag: "wx"});
			const entrySha256=sha256(await readFile(join(app,entry)));
			await writeFile(join(app,"index.html"),'<main></main><script>globalThis.recordReady=Promise.withResolvers();onerror=e=>recordReady.reject(String(e));onunhandledrejection=e=>recordReady.reject(String(e.reason))</script><script type="module" src="./'+entry+'"></script>',{flag: "wx"});
			await build({root: app,configFile: false,envDir: false,publicDir: false,logLevel: "error",worker: {format: "es"},build: {target: "esnext",assetsInlineLimit: 0,minify: false}});
			const site=join(scratch,kind+"-site"),moved=join(scratch,kind+"-moved");await rename(join(app,"dist"),site);await rm(app,{recursive: true});
			const assets=async dir=>{
				const root=join(dir,"assets"),names=(await readdir(root)).filter(f=>f.endsWith(".wasm"));
				return [...new Set(await Promise.all(names.map(async name=>sha256(await readFile(join(root,name))))))].sort();
			};
			const hashes=await assets(site);assert.deepEqual(hashes,report.installedBytes);
			const run=dir=>runFiveBrowserEngines(dir,pw,startSiteServer,v=>assert.deepEqual(Object.keys(v).sort(),react?["page","react","worker"]:["page","worker"]));
			const first=await run(site);await rename(site,moved);assert.deepEqual(await assets(moved),hashes);
			const relocated=await run(moved);assert.deepEqual(relocated,first);
			for(const [engine,row] of Object.entries(first))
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
