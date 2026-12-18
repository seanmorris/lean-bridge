/** @file Rebuild the original multi-file apps using stock SDK metadata, outside the author and build trees. */
import assert from "node:assert/strict";
import {join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {replayNativeCallbackInstall} from "./repaired-callback-sdk-install.mjs";
import {callbackSdkFailures} from "./candidate-callback-sdk-verdict.mjs";
import {checkFunctionsDeployment} from "./successor-native-functions.mjs";

const application=(r,o)=>{
	const libs=o.deployment.stages.installed.pkgConfig.providers,selected=Object.fromEntries(Object.entries(libs).map(([n,p])=>[n,p.sha256]));
	checkFunctionsDeployment(o,{files: Object.fromEntries(Object.entries(selected).map(([n,h])=>["lib/"+n,{sha256: h}]))});
	assert.deepEqual([o.route,o.target,o.receiptSha256,o.runtimeIdentity,o.archive],[r.route,r.host,r.receipt,r.runtime,r.archive]);
	const cpp=r.host==="cpp",primary=cpp?"tariff-application.cpp":"tariff-application-function.c";
	const sources={...o.sources};delete sources["CMakeLists.txt"];
	const row={profile: r.host,path: r.route,archive: r.archive,receipt: r.receipt,runtime: r.runtime,binding: r.binding,manifest: r.manifest,caller: sources[primary],functionSources: sources,libraries: Object.keys(selected).sort(),stdout: sha256(o.output+"\n"),checks: o.output.split("\n").length};
	return {primary,selected,row};
};
/**
 * Recheck all executed stages, including the formerly occupied prefix, without requiring a second compiler invocation.
 *
 * @param result - Authenticated product archives and original hosted applications.
 * @param independent - Separately compiled and installed applications.
 */
export function checkNativeFunctionInstalls(result,independent)
{
	assert.equal(independent.length,6);assert.equal(result.rows.length,6);
	for(const [i,r] of result.rows.entries())
	{
		const {row,selected}=application(r,result.observations.first[i]),entry=independent[i],t=entry.trial;
		assert.deepEqual([entry.route,entry.host,entry.sources],[r.route,r.host,row.functionSources]);
		assert.deepEqual(callbackSdkFailures(t,row,"native-functions"),[]);assert.deepEqual(Object.keys(t.binaries).sort(),["config","pkg"]);
		for(const v of Object.values(t.binaries))assert.match(v,/^[0-9a-f]{64}$/u);
		assert.deepEqual(t.buildTree.selected,selected);
		for(const [stage,dir] of [["installed","installed sdk"],["relocated","moved sdk"],["reoccupied","moved sdk"]])
		{
			assert.deepEqual(Object.keys(t[stage]).sort(),["config","pkg"]);
			for(const s of Object.values(t[stage]))
			{
				const expected=Object.fromEntries(row.libraries.map(n=>[n,dir+"/lib/"+n]));
				assert.deepEqual([s.status,s.exit,s.selected,s.providers,s.stdout,s.search.map(v=>v.paths)],["passed",0,selected,expected,row.stdout,[["$ORIGIN/../lib"]]]);
			}
		}
	}
}
/**
 * Compile and run source-free consumer installs from the first and second author releases.
 *
 * @param result - Authenticated six SDKs and the hosted output from the stock clients.
 * @param root - Original bounded upload directory.
 * @param read - Public caller source at the exact product revision.
 * @param [fixed] - Reproduce the build path inside each private consumer.
 */
export async function reinstallNativeFunctionClients(result,root,read,fixed=false)
{
	const out=[];
	for(const [i,r] of result.rows.entries())
	{
		const {primary,selected,row}=application(r,result.observations.first[i]),units={};let caller;
		for(const [name,hash] of Object.entries(row.functionSources))
		{
			const b=read("tests/fixtures/structured-types/"+name);assert.equal(sha256(b),hash);
			if(name===primary)caller=b;else units[name]=b;
		}
		const archive=join(root,"first/sets",r.route,r.archive.path),trial=await replayNativeCallbackInstall("native-functions",row,archive,caller,selected,null,units,fixed);
		out.push({route: r.route,host: r.host,sources: row.functionSources,trial});
		console.log(r.route+"/"+r.host+": independent CMake and pkg-config applications passed before and after relocation");
	}
	checkNativeFunctionInstalls(result,out);return out;
}
