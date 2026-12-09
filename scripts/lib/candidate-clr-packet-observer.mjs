/** @file Record relocated stdout and stderr after the candidate's original NuGet checks and cleanup. */
import assert from "node:assert/strict";
import {readFile,readdir,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {verifyNativeFiles} from "../../src/build/native-artifacts.mjs";

export async function observeClrPacket(options,folder,runOriginal,run,clean){
	const outer=await readFile(join(options.handoff,"package-set-receipt.json"));
	const matches=[];for(const p of ["ordinary-source","reviewed-ir"]){
		const bytes=await readFile(join(folder,p,"handoff/package-set-receipt.json")).catch(e=>{if(e.code!=="ENOENT")throw e;});
		if(bytes?.equals(outer))matches.push(p);
	}
	assert.equal(matches.length,1);const [route]=matches;
	const installed=await runOriginal(options);
	const root=options.consumer,deployed=join(root,"relocated"),runtime=join(root,"runtime-only"),tool=join(runtime,"dotnet");
	assert.deepEqual((await readdir(root)).sort(),["relocated","runtime-only"]);
	const env={...clean,DOTNET_ROOT:runtime,DOTNET_MULTILEVEL_LOOKUP:"0",DOTNET_NOLOGO:"1"};
	const sdks=await run(tool,["--list-sdks"],deployed,env);assert.deepEqual(sdks,{code:0,stdout:"",stderr:""});
	const launches=[];for(let i=0;i<2;i++)launches.push(await run(tool,["Consumer.dll"],deployed,env));
	await verifyNativeFiles(deployed,installed.deployment);
	const trace={route,receipt:sha256(outer),sdkList:sdks,launches,application:sha256(await readFile(join(deployed,"Consumer.dll"))),runtime:sha256(await readFile(tool))};
	await writeFile(join(folder,route,"runtime-launches.json"),canonicalJson(trace),{flag:"wx"});return installed;
}
