/** @file Negative controls for two SDKs that expose the same library names and contents. */
import assert from "node:assert/strict";
import {mkdir,mkdtemp,rm,symlink,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";
import {checkValueTrial,collectionOutput} from "../scripts/lib/successor-native-values.mjs";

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
