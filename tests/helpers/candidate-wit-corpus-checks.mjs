/** @file Cheap WIT staging and loader controls; these are not candidate-level execution evidence. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFile,mkdir,mkdtemp,readFile,rm,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { stageObservedPackageTest } from "../../scripts/lib/candidate-handoff-observer.mjs";
import { observeWitCaller,witLoadedFiles } from "../../scripts/lib/candidate-wit-relocation.mjs";
import { witSuites } from "../../scripts/lib/candidate-wit-corpus.mjs";

test("only the WIT callback suites receive a relocation hook; all candidate tests remain unchanged",async()=>{
	const root=fileURLToPath(new URL("../../",import.meta.url)),tmp=await mkdtemp(join(tmpdir(),"lb-wit-stage-check-"));
	try
	{
		for(const suite of Object.keys(witSuites))
		{
			const name=suite+".test.mjs",dir=join(tmp,suite),file=await stageObservedPackageTest(root,name,dir,tmp);
			assert.deepEqual(await readFile(file),await readFile(join(root,"tests",name)));
			const policy=await readFile(join(dir,"tests/helpers/copied-fixture-install.mjs"),"utf8");
			assert.equal(policy.includes("import {observeWitCaller as observe}"),suite!=="wit-compounds");
		}
	}
	finally
	{ await rm(tmp,{recursive: true,force: true}); }
});

test("a moved executable must actually load all six libraries from its own package",async()=>{
	const scratch=await mkdtemp(join(tmpdir(),"lb-wit-real-loader-"));
	try
	{
		const root=join(scratch,"wit-wasi"),folder=join(scratch,"evidence"),dir=join(folder,"ordinary-source"),handoff=join(dir,"handoff");
		const name="callables-1.0.0-wit-wasi",installed=join(root,name),lib=join(installed,"lib");
		await mkdir(lib,{recursive: true}); await mkdir(handoff,{recursive: true});
		await writeFile(join(handoff,"package-set-receipt.json"),"original");
		const libs=["libcallables.so","libcallables_wasmtime.so","libcomponent_1.so","liblean_bridge_native.so","libleanshared.so","libwasmtime.so"];
		const cc=(args,input)=>execFileSync("/usr/bin/cc",args,{input,encoding: "utf8",cwd: root,timeout: 10000});
		cc(["-shared","-fPIC","-x","c","-","-o",join(lib,libs[0])],"int marker(void){return 42;}\n");
		for(const p of libs.slice(1)) await copyFile(join(lib,libs[0]),join(lib,p));
		const b=await readFile(join(lib,libs[0])),files=Object.fromEntries(libs.map(p=>["lib/"+p,{bytes: b.length,sha256: sha256(b)}]));
		await writeFile(join(installed,"lean-bridge-package.json"),canonicalJson({files}));
		const source='#include <stdio.h>\nint main(void){puts("callable-wit-ok:123");return 0;}\n';
		await writeFile(join(root,"consumer.c"),source);
		cc(["consumer.c","-L"+lib,"-Wl,--no-as-needed",...libs.map(p=>"-l:"+p),"-Wl,-rpath,$ORIGIN/"+name+"/lib","-o","consumer"]);
		const opts={profile: "wit-wasi",consumer: scratch,handoff,packages: [{name: "callables",version: "1.0.0",target: "wit-wasi",artifacts: [{sha256: sha256("fixture")}]}]};
		await observeWitCaller(opts,{command: join(root,"consumer"),checks: 123,offlineInstall: true,compilerFreePath: true,consumerSha256: sha256(source)},folder);
		const r=JSON.parse(await readFile(join(dir,"relocation.json")));assert.equal(r.runs.length,2);assert.deepEqual(r.runs[0],r.runs[1]);
		assert.deepEqual(r.runs[0].result,{checks: 123});assert.deepEqual(Object.keys(r.runs[0].libraries).sort(),Object.keys(files).sort());
		const lines=libs.map(p=>"  99: calling init: "+join(lib,p));
		await assert.rejects(witLoadedFiles(lines.slice(1).join("\n"),installed,files));
		await copyFile(join(lib,libs[0]),join(scratch,libs[0]));
		await assert.rejects(witLoadedFiles([...lines,"  99: calling init: "+join(scratch,libs[0])].join("\n"),installed,files));
	}
	finally
	{ await rm(scratch,{recursive: true,force: true}); }
});
