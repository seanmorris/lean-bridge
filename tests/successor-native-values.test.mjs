/** @file Negative controls for two SDKs that expose the same library names and contents. */
import assert from "node:assert/strict";
import {mkdir,mkdtemp,rm,symlink,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";
import {checkValueTrial,collectionOutput} from "../scripts/lib/successor-native-values.mjs";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {recursiveOrigin,recursiveSdkFixture,recursiveSdkProduct,verifiedRecursiveSdkPositions} from "../scripts/lib/successor-recursive-sdk.mjs";

test("collection output rejects foreign providers, duplicates and changed counts",async t=>{
	const root=await mkdtemp(join(tmpdir(),"collection-provider-"));t.after(()=>rm(root,{recursive: true,force: true}));
	const names=["a.so","b.so"],original=join(root,"original"),sdk=join(root,"moved"),line="collection-ok:87:27:9:0";
	for(const path of [original,sdk])
	{
		await mkdir(join(path,"lib"),{recursive: true});for(const n of names)await writeFile(join(path,"lib",n),"identical");
	}
	await symlink(join(original,"lib/a.so"),join(sdk,"lib/alias.so"));
	const output=(a,b,count=line)=>count+"\nlibrary:"+a+"\nlibrary:"+b+"\n";
	const a=join(sdk,"lib/a.so"),b=join(sdk,"lib/b.so");
	assert.equal(await collectionOutput(output(b,a),sdk,names,line),line+"\n");
	await assert.rejects(collectionOutput(output(join(sdk,"lib/alias.so"),b),sdk,names,line),/foreign library/u);
	await assert.rejects(collectionOutput(output(a,a),sdk,names,line));
	await assert.rejects(collectionOutput(output(a,b,"collection-ok:87:27:8:0"),sdk,names,line));
});

test("recursive coverage rejects an untested field, missing second install or stale provider even with matching library bytes",async ()=>{
	const {old}=await recursiveSdkFixture(),digest=v=>sha256(canonicalJson(v)),roots=[0,1,2,3].map(digest);
	const rows=[],trials={first: {},second: {}};
	for(const prior of old.rows)
	{
		const {path,profile,checks,stdout,header,model,tree,binding,archive,receipt,manifest}=prior;
		const libraries=Object.keys(prior.libraries).filter(n=>profile==="c"||!["libgmp.so.10","libstructured_gmp.so"].includes(n)).sort();
		const selected=Object.fromEntries(libraries.map(n=>[n,digest(n)]));
		const positions=[...["parameter","result","callback-parameter","callback-result"].map(k=>[profile,"recursive",path,k].join("/")),...["callback-parameter","callback-result"].map(k=>[profile,"alias",path,k].join("/"))].sort();
		const row={path,profile,checks,stdout,header,model,tree,binding,archive,receipt,manifest,libraries,selected,positions,caller: prior.source};rows.push(row);
		const providers=prefix=>Object.fromEntries(libraries.map(n=>[n,prefix+"/lib/"+n]));
		const observe=prefix=>({status: "passed",exit: 0,checks,stdout,selected,providers: providers(prefix),search: [{tag: "RUNPATH",paths: ["$ORIGIN/../lib"]}]});
		const installed=observe("installed sdk"),moved=observe("moved sdk"),pair={pkg: moved,config: moved};
		const trial={receipt,manifest,binding,caller: prior.source,archive: archive.sha256,unchangedExecutables: true,buildTree: installed,installed: {pkg: installed,config: installed},relocated: pair,reoccupied: pair,binaries: {pkg: digest(0),config: digest(1)}};
		for(const pass of ["first","second"])trials[pass][path+"/"+profile]=structuredClone(trial);
	}
	const record={product: recursiveSdkProduct,verifier: recursiveOrigin.verifier,roots,rows},refresh=r=>digest({product: r.product,verifier: r.verifier,roots: r.roots,rows: r.rows});
	const r={...record,scope: "successor-stock-recursive-sdk",comparison: refresh(record),trials,hosted: {...recursiveOrigin,attempt: 1,digest: "sha256:"+digest(0),log: digest(1)}};
	assert.equal((await verifiedRecursiveSdkPositions(r)).length,24);
	const extra=structuredClone(r);extra.rows[0].positions.push("c/recursive/ordinary-source/field");extra.comparison=refresh(extra);
	await assert.rejects(verifiedRecursiveSdkPositions(extra));
	const absent=structuredClone(r);delete absent.trials.second["reviewed-ir/cpp"];await assert.rejects(verifiedRecursiveSdkPositions(absent));
	const wrong=structuredClone(r),t=wrong.trials.second["ordinary-source/c"];t.reoccupied=structuredClone(t.installed);await assert.rejects(verifiedRecursiveSdkPositions(wrong));
});

test("C and C++ stock evidence requires both link methods, portable search and unchanged provider hashes",()=>{
	const hash="1".repeat(64),row={checks: 12,receipt: hash,caller: hash,binding: hash,archive: {sha256: hash},manifest: hash,stdout: hash,libraries: ["a.so"]};
	const selected={"a.so": hash},obs={status: "passed",exit: 0,checks: 12,stdout: hash,selected,providers: {"a.so": "installed sdk/lib/a.so"},search: [{tag: "RUNPATH",paths: ["$ORIGIN/../lib"]}]};
	const identity={...row,archive: hash},pair={pkg: obs,config: obs},moved={...obs,providers: {"a.so": "moved sdk/lib/a.so"}},relocated={pkg: moved,config: moved};
	const trial={...identity,unchangedExecutables: true,buildTree: obs,installed: pair,relocated,reoccupied: relocated,binaries: {pkg: hash,config: hash}};
	checkValueTrial(trial,row,"compounds",selected);
	assert.throws(()=>checkValueTrial({...trial,reoccupied: {pkg: obs}},row,"compounds",selected));
	const changed={...obs,search: [{tag: "RUNPATH",paths: ["$ORIGIN/../lib","/producer/lib"]}]},both={pkg: changed,config: changed};
	assert.throws(()=>checkValueTrial({...trial,installed: both,relocated: both,reoccupied: both},row,"compounds",selected));
	assert.throws(()=>checkValueTrial(trial,row,"compounds",{"a.so": "2".repeat(64)}));
	assert.throws(()=>checkValueTrial({...trial,relocated: pair,reoccupied: pair},row,"compounds",selected));
});
