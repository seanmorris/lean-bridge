/** @file Standalone installed consumer: only original WIT archives and downstream source enter this process. */
import assert from "node:assert/strict";
import {runCleanStockApplication} from "./lib/stock-clean-exec.mjs";
import {execFileSync} from "node:child_process";
import {mkdir,readFile,realpath,rename,rm} from "node:fs/promises";
import {basename,join} from "node:path";
import {deploymentFileHash as hash} from "./lib/candidate-deployment-digest.mjs";
const rows=JSON.parse(await readFile("witness.json")),root=await realpath(".");
const offline={PATH: "/unavailable",LC_ALL: "C",RAYON_NUM_THREADS: "1"},tools={...offline,PATH: "/usr/bin:/bin"};
const run=(cmd,args,env=offline,input)=>execFileSync(cmd,args,{env,input,encoding: "utf8",timeout: 120000,maxBuffer: 2<<20});
const installed=join(root,"installed sdk"),moved=join(root,"relocated"),out=[];
assert.deepEqual(rows.map(r=>r.path),["ordinary-source","reviewed-ir"]);
for(const [i,r] of rows.entries())
{
	const tar=i+".tar.gz";assert.equal(await hash(tar),r.archive);await mkdir(r.path);
	run("/usr/bin/tar",["-xzf",tar,"--no-same-owner","--strip-components=1","-C",r.path],tools);
	const manifest=JSON.parse(await readFile(join(r.path,"lean-bridge-package.json")));
	assert.deepEqual([manifest.name,manifest.runtimeIdentity],["structured",r.runtime]);
	for(const [p,id] of Object.entries(r.libraries))
	{assert.deepEqual(manifest.files[p],id);assert.equal(await hash(join(r.path,p)),id.sha256);}
	await rm(tar);
}
for(const [i,r] of rows.entries())
{
	const other=rows[1-i];await rename(r.path,installed);await mkdir(join(installed,"bin"));
	const raw=run("/usr/bin/pkg-config",["--cflags","--libs","structured-wit"],{...tools,PKG_CONFIG_LIBDIR: join(installed,"lib/pkgconfig")});
	const flags=JSON.parse(run("/usr/bin/python3",["-c","import json,shlex,sys;print(json.dumps(shlex.split(sys.argv[1])))",raw],tools)),includes=flags.filter(x=>x.startsWith("-I"));assert.ok(includes.length);
	for(const [cc,std,lang] of [["cc","c11","c"],["c++","c++20","c++"]])
		run("/usr/bin/"+cc,["-std="+std,"-x",lang,"-Wall","-Wextra","-Werror",...includes,"-fsyntax-only","-"],tools,'#include "structured_wasmtime.h"\n#include "structured_wasmtime.h"\n');
	const probes={},sources=Object.keys(r.programs).sort();assert.deepEqual(sources,["boundary","consumer","documentation","values"]);
	for(const name of [...sources,"boundary.so"])
	{
		const shared=name==="boundary.so",key=shared?"boundary":name,src=i+"-"+key+".c",dest=join(installed,"bin",name);
		assert.equal(await hash(src),r.programs[key]);
		run("/usr/bin/cc",["-std=c11","-Wall","-Wextra","-Werror","-UNDEBUG",...shared?["-fPIC","-shared","-DINJECT_RESULT",src,...includes]:["-pthread",src,...flags,"-ldl"],"-o",dest],tools);
		probes[name]={sourceSha256: r.programs[key],executableSha256: await hash(dest)};
	}
	for(const n of sources)await rm(i+"-"+n+".c");
	const stages={};
	for(const [stage,dir] of [["installed",installed],["moved",moved],["reoccupied",moved]])
	{
		if(stage==="moved")await rename(installed,moved);if(stage==="reoccupied")await rename(other.path,installed);
		const providers={};
		for(const name of sources)
		{
			const file=join(dir,"bin",name);assert.equal(await hash(file),probes[name].executableSha256);
			assert.deepEqual([...run("/usr/bin/readelf",["-dW",file]).matchAll(/\((?:RUNPATH|RPATH)\)[^\n]*\[([^\]]*)\]/gu)].map(x=>x[1]),["$ORIGIN/../lib"]);
			const trace=run("/lib64/ld-linux-x86-64.so.2",["--list",file]);providers[name]={};
			for(const [p,id] of Object.entries(r.libraries))
			{
				const lib=basename(p),hits=[...trace.matchAll(/^\s*(\S+) => (.+?) \(0x[\da-f]+\)\s*$/gmu)].filter(m=>m[1]===lib);
				assert.equal(hits.length,1);const selected=await realpath(hits[0][2]);assert.equal(selected,join(dir,p));
				const digest=await hash(selected);assert.equal(digest,id.sha256);providers[name][lib]={file: basename(dir)+"/"+p,sha256: digest};
			}
		}
		const invoke=n=>runCleanStockApplication(join(dir,"bin",n),[],{env: offline,timeout: 120000,maxBuffer: 2<<20});
		const observation={typed: JSON.parse(invoke("consumer")),values: JSON.parse(invoke("values")),documentation: {verbatim: true,stdout: invoke("documentation")}};
		assert.deepEqual(observation,r.expected);stages[stage]={providers,observation};
	}
	const faults=[],boundary=join(moved,"bin/boundary.so");assert.equal(await hash(boundary),probes["boundary.so"].executableSha256);
	for(const expected of r.faults)
	{
		const actual=JSON.parse(runCleanStockApplication(join(moved,"bin/boundary"),[],{env: {...offline,LD_PRELOAD: boundary,LEAN_BRIDGE_WIT_RESULT_FAULT: expected.mode},timeout: 120000,maxBuffer: 2<<20}));
		assert.deepEqual(actual,expected);faults.push(actual);
	}
	out.push({path: r.path,archive: r.archive,decoy: other.archive,probes,stages,faults});
	await rename(installed,other.path);await rename(moved,r.path);
}
console.log(JSON.stringify(out));
