/** @file Negative controls for successor WIT evidence scope and the original public fixture. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {installedOwnedCaller,installedWitCallerSource} from "../scripts/lib/candidate-owned-installed-shapes.mjs";
import {ownedWitDeploymentPositions,witOwnedReference} from "../scripts/lib/successor-wit-owned.mjs";
import {checkRecursiveWitDeployment,recursiveWitReference} from "../scripts/lib/successor-wit-recursive-sdk.mjs";
import {recursiveWitPositions} from "../scripts/lib/successor-recursive-wit-upload.mjs";

test("WIT ownership sites require all four packages and do not count wrappers as direct resource callbacks",async ()=>{
	const ref=await witOwnedReference(),rows=ref.map(p=>({path: p.route,profile: "wit-wasi",archive: {sha256: p.archive},receipt: p.receipt,source: p.tree,caller: p.caller.installed,checks: p.checks,sites: p.sites,contract: p.contract,api: p.api}));
	const ids=await ownedWitDeploymentPositions(rows);
	assert.equal(ids.length,24);assert.ok(!ids.includes("wit-wasi/resource/ordinary-source/callback-result"));
	assert.ok(ids.includes("wit-wasi/checked-record/reviewed-ir/callback-result"));
	for(const change of [
		r=>r.pop()
		, r=>{r[1].archive=r[0].archive;}
		, r=>{r[1].receipt=r[0].receipt;}
		, r=>{r[0].checks--;}
		, r=>{r[0].contract.callback=null;}
		, r=>{r[2].sites.resourceField="other";}
		, r=>{r[3].caller=r[2].caller;}
	]){
		const altered=structuredClone(rows);change(altered);await assert.rejects(ownedWitDeploymentPositions(altered));
	}
});
test("both independently authored ownership fixtures retain the exact Wasmtime call sites",()=>{
	const read=p=>readFileSync(new URL("../"+p,import.meta.url));
	for(const full of [true,false])
	{
		const raw=read("tests/fixtures/structured-types/owned-checked-record-"+(full?"installed":"result-only")+".c");
		const c=installedWitCallerSource(raw,full);
		assert.equal(sha256(c),installedOwnedCaller("wit",full,read).installed);
		assert.ok(c.includes("owned_checked_records_wasmtime_session_open"));assert.ok(c.includes("wit-wasi:"));
		assert.throws(()=>installedOwnedCaller("wit",full,()=>Buffer.from(c)));
	}
});
test("recursive WIT requires the documented example, actual moved providers and every typed failure observation",async ()=>{
	const [old]=await recursiveWitReference(),observation={typed: old.typed,values: old.values,documentation: old.documentation};
	const r={reviewed: false,model: {sourceIdentity: {sourceTreeSha256: old.tree}},sourceSha256: old.source,documentation: {consumerSha256: old.programs.documentation},package: {artifacts: [old.archive]},checkedSourceUnchanged: true,witOnly: true,deterministicReassembly: true,compilerFreeReassembly: true,rejectsRegeneratedSourceDrift: 9};
	const stages={};
	for(const [stage,prefix] of [["installed","installed sdk"],["moved","relocated"],["reoccupied","relocated"]])
	{
		const paths=Object.fromEntries(Object.entries(old.libraries).map(([p,id])=>[p.slice(4),{file: prefix+"/"+p,sha256: id.sha256}]));
		stages[stage]={observation,providers: Object.fromEntries(Object.keys(old.programs).map(n=>[n,structuredClone(paths)]))};
	}
	r.installed={sourceFreeInstallation: true,compilerFreeExecution: true,sourceAndHandoffRemovedBeforeExecution: true,publicHeadersOnly: true,offline: true,nodelete: true,archiveSha256: old.archive.sha256,repeatExecutions: 2,resultFaults: old.faults,observations: [observation,observation],libraries: old.libraries,packageReceipt: {files: old.libraries},probes: old.probes,stages};
	checkRecursiveWitDeployment(r,old);
	for(const change of [
		v=>{v.stages.reoccupied.providers.values["libwasmtime.so"].file="installed sdk/lib/libwasmtime.so";}
		, v=>{delete v.stages.installed.providers.documentation;}
		, v=>{delete v.stages.moved;}
		, v=>v.resultFaults.pop()
		, v=>{v.probes.values.sourceSha256=v.probes.consumer.sourceSha256;}
	]){
		const altered=structuredClone(r);change(altered.installed);assert.throws(()=>checkRecursiveWitDeployment(altered,old));
	}
});
test("recursive WIT credit requires both authors and excludes a record field even when the tree contains nested arrays",async ()=>{
	const ref=await recursiveWitReference(),rows=ref.map(r=>{
		const observation={typed: r.typed,values: r.values,documentation: r.documentation},stages={};
		for(const [s,prefix] of [["installed","installed sdk"],["moved","relocated"],["reoccupied","relocated"]])
		{
			const providers=Object.fromEntries(Object.keys(r.programs).map(method=>[method,Object.fromEntries(Object.entries(r.libraries).map(([k,v])=>[k.slice(4),{file: prefix+"/"+k,sha256: v.sha256}]))]));
			stages[s]={observation,providers};
		}
		return {...r,stages};
	});
	const ids=await recursiveWitPositions(rows);assert.equal(ids.length,12);assert.ok(ids.every(id=>!id.endsWith("/field")));
	for(const change of [
		r=>r.pop()
		, r=>{r[1].archive=r[0].archive;}
		, r=>{r[0].contract.recursive.push("field");}
		, r=>{r[1].stages.reoccupied.providers.documentation["libstructured.so"].file="installed sdk/lib/libstructured.so";}
	]){
		const bad=structuredClone(rows);change(bad);await assert.rejects(recursiveWitPositions(bad));
	}
});
