/** @file Link pinned Wasmtime clients with the unmodified pkg-config flags, then move their complete installed SDK. */
import assert from "node:assert/strict";
import {access,link,mkdir,readFile,realpath,rename,rm,writeFile} from "node:fs/promises";
import {basename,join,relative} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {checkWitFinExports} from "./candidate-wit-direct-fin.mjs";
import {checkFinWitTrial,finStem} from "./successor-wit-fin.mjs";

const runtime={PATH: "/no-author-tools",LANG: "C",LC_ALL: "C"};
/**
 * Retain the application's real provider paths, including after reoccupying the original prefix.
 *
 * @param report - JSON emitted by the pinned caller.
 * @param prefix - Current SDK install.
 * @param root - Root used only to make evidence relocatable.
 * @param expected - Complete provider digests authenticated by the SDK.
 */
export async function finMappedProviders(report,prefix,root,expected)
{
	const {loadedLibraries,...value}=report;assert.equal(new Set(loadedLibraries).size,loadedLibraries.length);
	const providers={};
	for(const [name,digest] of Object.entries(expected))
	{
		const paths=loadedLibraries.filter(p=>basename(p)===name);assert.equal(paths.length,1,name);
		const file=await realpath(paths[0]);assert.equal(file,join(prefix,"lib",name),"Foreign SDK provider: "+name);
		const actual=sha256(await readFile(file));assert.equal(actual,digest,name);providers[name]={file: relative(root,file),sha256: actual};
	}
	return {value,providers};
}
/**
 * Use only a finished archive, a downstream C compiler, the advertised pkg-config module and the original clients.
 *
 * @param options - Isolated trial, authenticated SDK, public apps, and pinned tool runners.
 * @param spec - Package coordinate, signature oracle and observation checker.
 */
export async function stockWitClientTrial(options,spec)
{
	const {root,archive,row,programs,run,pkgFlags,wasm,author}=options;
	const clean=(bin,args,cwd,env=runtime)=>run(bin,args,cwd,env).then(r=>{assert.equal(r.stderr,"");return r.stdout;});
	await clean("/usr/bin/tar",["--no-same-owner","--no-same-permissions","--use-compress-program=/usr/bin/gzip","-xf",archive],root);
	const {name,stem}=spec,installed=join(root,"installed"),moved=join(root,"moved");await rename(join(root,stem),installed);
	const file=join(installed,"component",name+".wasm");await clean(wasm,["validate","--features","component-model",file],root);
	for(const input of [file,join(installed,"wit",name+".wit")])spec.signatures(JSON.parse(await clean(wasm,["component","wit",input,"--json"],root)));
	const compile={...runtime,PATH: "/usr/bin:/bin",PKG_CONFIG_LIBDIR: join(installed,"lib/pkgconfig")},flags=await pkgFlags(run,name+"-wit",root,compile),clients={};
	await mkdir(join(installed,"bin"));const cwd=join(root,"application");await mkdir(cwd);
	for(const [id,b] of Object.entries(programs))
	{
		const f=join(root,id+".c"),exe=join(installed,"bin",id);await writeFile(f,b,{flag: "wx"});
		await clean("/usr/bin/cc",["-std=c11","-UNDEBUG","-Wall","-Wextra","-Werror",f,...flags,"-o",exe],root,compile);
		const elf=await clean("/usr/bin/readelf",["-dW",exe],root);
		assert.deepEqual([...elf.matchAll(/\((?:RPATH|RUNPATH)\)[^\n]*\[([^\]]*)\]/gu)].map(m=>m[1]),["$ORIGIN/../lib"]);
		clients[id]={source: sha256(b),binary: sha256(await readFile(exe)),stages: {}};await rm(f);
	}
	const observe=async (prefix,stage)=>{
		for(const [id,c] of Object.entries(clients))
		{
			const exe=join(prefix,"bin",id),binary=sha256(await readFile(exe));assert.equal(binary,c.binary);
			const stdout=await clean(exe,[],cwd);let report;
			if(spec.parseOutput)
			{
				const value=spec.parseOutput(stdout),traced=await run(exe,[],cwd,{...runtime,LD_DEBUG: "libs"});
				assert.equal(traced.stdout,stdout,"Loader observation changed the public outcome");
				const loadedLibraries=[...traced.stderr.matchAll(/^\s*\d+:\s+calling init: (.+?)\s*$/gmu)].map(m=>m[1]);
				report={...value,loadedLibraries};
			}
			else report=JSON.parse(stdout);
			c.stages[stage]={binary,...await finMappedProviders(report,prefix,root,row.providers)};
		}
	};
	await observe(installed,"installed");await rename(installed,moved);await assert.rejects(access(installed),{code: "ENOENT"});await observe(moved,"moved");
	await mkdir(join(installed,"lib"),{recursive: true});
	for(const name of Object.keys(row.providers))await link(join(moved,"lib",name),join(installed,"lib",name));
	await observe(moved,"reoccupied");const trial={author,consumer: sha256(root),clients};spec.check(trial,row.providers,row.route);return trial;
}
/**
 * Exercise both fixed-bound Fin clients with their original contract.
 *
 * @param options - Trial roots, public programs and tool runners.
 */
export const stockFinWitTrial=options=>stockWitClientTrial(options,{name: "nativefin",stem: finStem,signatures: checkWitFinExports,check: checkFinWitTrial});
