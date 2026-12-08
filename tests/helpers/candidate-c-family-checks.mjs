/** @file Small native verifier controls, not release-candidate or Lean behavior evidence. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir,mkdtemp,readFile,rm,symlink,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname,join } from "node:path";
import test from "node:test";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { observeCFamilyConsumer } from "../../scripts/lib/candidate-c-family-relocation.mjs";
import { nativeCorpusSuites } from "../../scripts/lib/candidate-c-family-corpus.mjs";
import { stageObservedPackageTest } from "../../scripts/lib/candidate-handoff-observer.mjs";
import { corpusCandidate } from "../../scripts/lib/candidate-npm-corpus.mjs";

test("the native observer stages the five exact candidate tests without rewriting their public callers",async()=>{
	const scratch=await mkdtemp(join(tmpdir(),"lb-observe-control-"));
	try
	{
		for(const [suite,[,,,name]] of Object.entries(nativeCorpusSuites))
		{
			const root=join(scratch,suite),file=suite+".test.mjs",original=execFileSync("git",["show",corpusCandidate+":tests/"+file]);
			assert.ok(original.includes('test("'+name+'"')); const staged=await stageObservedPackageTest(process.cwd(),file,root,join(root,"retained"));
			assert.deepEqual(await readFile(staged),original);
			assert.ok((await readFile(join(root,"tests/helpers/copied-fixture-install.mjs"),"utf8")).includes("const observed=await original(options);"));
		}
	}
	finally
	{ await rm(scratch,{recursive: true,force: true}); }
});

test("the runtime-only observer resolves shipped ELF libraries after moving the binary and rejects a wrong caller digest",{
	skip: process.platform!=="linux" || process.arch!=="x64"
},async()=>{
	const scratch=await mkdtemp(join(tmpdir(),"lb-native-elf-control-"));
	try
	{
		const store=async(p,bytes)=>{await mkdir(dirname(p),{recursive: true});await writeFile(p,bytes);};
		const folder=join(scratch,"records"),dir=join(folder,"ordinary-source"),handoff=join(dir,"handoff");
		const model=canonicalJson({control: true}); await store(join(dir,"model.json"),model);
		await store(join(handoff,"package-set-receipt.json"),canonicalJson({testOnly: true}));
		for(const profile of ["c","cpp"])
		{
			const consumer=join(scratch,"client"),root=join(consumer,profile),name=profile==="cpp" ? "callables-api" : "callables";
			const installed=join(root,name+"-1.0.0-"+profile),ext=profile==="c" ? "h" : "hpp";
			const files={}; const put=async(p,bytes)=>{await store(join(installed,p),bytes);files[p]={bytes: Buffer.byteLength(bytes),sha256: sha256(bytes)};};
			await put("share/lean-bridge/component/model.json",model);
			await put("include/callables."+ext,(profile==="cpp" ? 'extern "C" ' : "")+"int answer(void);\n");
			await put("lib/pkgconfig/"+name+".pc",[
				"prefix=${pcfiledir}/../.."
				, "Name: "+name
				, "Description: verifier control"
				, "Version: 1.0.0"
				, "Cflags: -I${prefix}/include"
				, "Libs: -L${prefix}/lib -Wl,-rpath,${prefix}/lib -lcallables"
				, ""
			].join("\n"));
			for(const [lib,source,args] of [
				["leanshared","int control(void){return 41;}",[]]
				, ["callables","int control(void); int answer(void){return 1+control();}",["-L"+join(installed,"lib"),"-Wl,-rpath,$ORIGIN","-lleanshared"]]
			]){
				const p="lib/lib"+lib+".so",target=join(installed,p);
				execFileSync("/usr/bin/cc",["-shared","-fPIC","-x","c","-","-o",target,...args],{input: source});
				const bytes=await readFile(target); files[p]={bytes: bytes.length,sha256: sha256(bytes)};
			}
			await store(join(installed,"lean-bridge-package.json"),canonicalJson({files,pkgConfig: name,runtimeIdentity: "runtime",bindingIrSha256: "binding"}));
			const source='#include "callables.'+ext+'"\n#include <stdio.h>\nint main(void){printf("control:%d\\n",answer());return 0;}\n';
			await store(join(root,"consumer."+profile),source); await mkdir(join(root,"tools"));
			for(const bin of ["as","ld"]) await symlink("/usr/bin/"+bin,join(root,"tools",bin));
			const pkg={target: profile,name,version: "1.0.0",artifacts: [{sha256: "archive"}],runtimeIdentity: "runtime"};
			const options={profile,consumer,handoff,packages: [pkg],fixture: {success: "control"}};
			const observed={command: join(root,"consumer"),consumerSha256: sha256(source),checks: 42};
			await assert.rejects(observeCFamilyConsumer(options,{...observed,consumerSha256: "wrong"},folder),assert.AssertionError);
			await observeCFamilyConsumer(options,observed,folder);
			const trace=JSON.parse(await readFile(join(dir,profile+"-relocation.json")));
			assert.deepEqual(trace.runs,[false,true].map(relocated=>({relocated,stdout: "control:42\n",libraries: ["libcallables.so","libleanshared.so"]})));
		}
	}
	finally
	{ await rm(scratch,{recursive: true,force: true}); }
});
